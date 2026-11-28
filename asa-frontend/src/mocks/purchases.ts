import type { InternalAxiosRequestConfig } from 'axios'
import { format, parseISO, subDays } from 'date-fns'
import type { MaterialUnit } from '@/features/rawMaterials/types'
import type { Purchase, PurchaseItem, PurchaseLine, PurchaseMethod, PurchaseStatus, PurchaseSummary } from '@/features/purchases/types'
import { PURCHASE_METHODS } from '@/features/purchases/units'
import { lineAmount, paymentStatusOf, round2 } from '@/features/sales/units'
import { formatNaira } from '@/lib/format'
import { hasAtMostTwoDecimals } from '@/lib/parseNumber'
import { productSaleRows } from './catalog'
import { requireAdmin, requireUser } from './guards'
import { bodyOf, fail, ok, onMockReset, queryOf, type Route } from './http'
import { applyStockChange } from './inventory'
import { paginate } from './listing'
import { addToSupplierOwed, materialStockRows, setMaterialUnitCost, supplierForPurchase } from './procurement'

/**
 *   GET  /purchases           ?page&pageSize&search&sortBy&sortOrder&status=pending|approved|rejected&payment=paid|partial|unpaid -> Paginated<Purchase>
 *   GET  /purchases/summary                                              -> PurchaseSummary
 *   GET  /purchases/items                                                -> PurchaseItem[]
 *   POST /purchases           { supplierId, purchasedOn, reference, lines: [{ itemId, quantity, unitCost? }], payment?, note } -> Purchase
 *   POST /purchases/:id/approve  { lines: [{ itemId, unitCost }], payment? }   -> Purchase   (management only)
 *   POST /purchases/:id/reject                                           -> Purchase   (management only)
 *   POST /purchases/:id/payments { amount, method, note }                -> Purchase   (management only)
 *
 * Goods go into stock the moment a purchase is recorded, through the stock ledger in ./inventory, because they
 * are physically there. Staff send no costs, so their purchase is "pending" with no money on it until management
 * prices and approves it (that is when what we owe the supplier goes up and a material's latest cost is set).
 * Management can price it at once, which makes it approved straight away. Rejecting takes the goods back out of
 * stock, and fails if some have been used since. Staff are never sent a cost, an amount paid or a balance.
 */

const iso = (d: Date) => format(d, 'yyyy-MM-dd')
const today = () => iso(new Date())
const isDate = (v: unknown): v is string => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(parseISO(v).getTime())
const validMethod = (v: unknown): v is PurchaseMethod => PURCHASE_METHODS.includes(v as PurchaseMethod)

let purchases: Purchase[] = []
let paymentCount = 0

// ---------------------------------------------------------------- what can be bought

type Item = PurchaseItem & { active: boolean }

/** Raw materials and cement for resale. Ids are the ledger's. Cement carries no cost, so it never has a last cost. */
function allItems(): Item[] {
    const materials: Item[] = materialStockRows().map((m) => ({ id: `material:${m.id}`, name: m.name, unit: m.unit, stock: m.stock, lastCost: m.unitCost, active: m.active }))
    const cement: Item[] = productSaleRows()
        .filter((p) => p.kind === 'cement')
        .map((p) => ({ id: `product:${p.id}`, name: p.name, unit: 'bags' as MaterialUnit, stock: p.stock, lastCost: null, active: p.active }))
    return [...materials, ...cement]
}

// ---------------------------------------------------------------- seed data

type Seed = [daysAgo: number, supplierId: string, reference: string, lines: [item: string, quantity: number, cost: number | null][], paid: number | 'full', method: PurchaseMethod, status: PurchaseStatus, recordedBy: 'staff' | 'admin']

/**
 * Oldest first, so the numbers run PUR-0001 upwards. Their stock effects are already in the stock figures.
 * Owed to Northern Cement Depot: PUR-0004 (500,000) + PUR-0006 (750,000). Owed to Rigasa Sand and Gravel: PUR-0007 (280,000).
 * PUR-0009 is pending but its Granite dust has since been used (stock is 0), so rejecting it fails: the "goods already used" case.
 */
const SEEDS: Seed[] = [
    [30, 's-1', 'NCD-2291', [['Cement (for block making)', 300, 9200]], 'full', 'transfer', 'approved', 'admin'],
    [24, 's-2', '', [['Sharp sand', 8, 28_000]], 'full', 'cash', 'approved', 'staff'],
    [20, 's-3', 'KGQ-118', [['Granite 3/8', 2, 95_000], ['Granite dust', 3, 35_000]], 'full', 'transfer', 'approved', 'admin'],
    [14, 's-1', 'NCD-2340', [['Dangote 3X cement 50kg', 100, 9000]], 400_000, 'transfer', 'approved', 'admin'],
    [12, 's-6', '', [['Granite 3/8', 1, null]], 0, 'cash', 'rejected', 'staff'],
    [8, 's-1', 'NCD-2377', [['Cement (for block making)', 200, 9200]], 1_090_000, 'transfer', 'approved', 'admin'],
    [6, 's-2', '', [['Sharp sand', 10, 28_000]], 0, 'cash', 'approved', 'admin'],
    [5, 's-5', '', [['Water', 10_000, 2]], 'full', 'cash', 'approved', 'staff'],
    [3, 's-3', '', [['Granite dust', 2, null]], 0, 'cash', 'pending', 'staff'],
    [1, 's-1', 'NCD-2402', [['BUA cement 50kg', 50, null]], 0, 'cash', 'pending', 'staff'],
]

const STAFF = 'Aisha Bello'
const ADMIN = 'Abdulkadir Musa'

function build(code: string, fields: { purchasedOn: string; supplierId: string; reference: string; lines: { item: Item; quantity: number; unitCost: number | null }[]; note: string; recordedBy: string }): Purchase {
    const lines: PurchaseLine[] = fields.lines.map(({ item, quantity, unitCost }) => ({
        itemId: item.id,
        itemName: item.name,
        unit: item.unit,
        quantity,
        unitCost,
        lineTotal: unitCost === null ? null : lineAmount(unitCost, quantity),
    }))
    return {
        id: `pu-${code.slice(4)}`,
        code,
        purchasedOn: fields.purchasedOn,
        supplierId: fields.supplierId,
        supplierName: supplierForPurchase(fields.supplierId)?.name ?? 'Supplier',
        reference: fields.reference,
        lines,
        status: 'pending',
        note: fields.note,
        recordedBy: fields.recordedBy,
        decidedBy: null,
        decidedOn: null,
        createdAt: `${fields.purchasedOn}T10:00:00.000Z`,
        total: null,
        amountPaid: null,
        balance: null,
        paymentStatus: null,
        payments: [],
    }
}

/** Prices a purchase and records what was paid now. Everything money-related is set here and nowhere else. */
function price(purchase: Purchase, costs: Map<string, number>, payment: { amount: number; method: PurchaseMethod } | null, by: string, on: string) {
    purchase.lines = purchase.lines.map((l) => {
        const unitCost = costs.get(l.itemId) ?? l.unitCost
        return { ...l, unitCost, lineTotal: unitCost === null ? null : lineAmount(unitCost, l.quantity) }
    })
    purchase.total = round2(purchase.lines.reduce((n, l) => n + (l.lineTotal ?? 0), 0))
    const paid = payment?.amount ?? 0
    purchase.payments = payment ? [{ id: `pp-${++paymentCount}`, amount: payment.amount, method: payment.method, receivedOn: on, receivedBy: by, note: '' }] : []
    purchase.amountPaid = paid
    purchase.balance = round2(purchase.total - paid)
    purchase.paymentStatus = paymentStatusOf(purchase.total, paid)
    purchase.status = 'approved'
    purchase.decidedBy = by
    purchase.decidedOn = on
}

function seed() {
    paymentCount = 0
    const items = allItems()
    purchases = SEEDS.map(([daysAgo, supplierId, reference, lines, paid, method, status, by], i) => {
        const on = iso(subDays(new Date(), daysAgo))
        const purchase = build(`PUR-${String(i + 1).padStart(4, '0')}`, {
            purchasedOn: on,
            supplierId,
            reference,
            lines: lines.map(([name, quantity, unitCost]) => ({ item: items.find((it) => it.name === name)!, quantity, unitCost })),
            note: '',
            recordedBy: by === 'admin' ? ADMIN : STAFF,
        })
        if (status === 'approved') {
            const total = round2(purchase.lines.reduce((n, l) => n + lineAmount(l.unitCost!, l.quantity), 0))
            const amount = paid === 'full' ? total : paid
            price(purchase, new Map(), amount > 0 ? { amount, method } : null, ADMIN, on)
        }
        if (status === 'rejected') Object.assign(purchase, { status: 'rejected', decidedBy: ADMIN, decidedOn: on })
        return purchase
    })
}
seed()
onMockReset(seed)

/** What a person is allowed to see. Staff get quantities and who and when, but no money at all. */
function show(p: Purchase, canSeeMoney: boolean): Purchase {
    if (canSeeMoney) return p
    return {
        ...p,
        lines: p.lines.map((l) => ({ ...l, unitCost: null, lineTotal: null })),
        total: null,
        amountPaid: null,
        balance: null,
        paymentStatus: null,
        payments: [],
    }
}

// ---------------------------------------------------------------- handlers

const isAdmin = (config: InternalAxiosRequestConfig) => requireUser(config).role === 'admin'

function findPurchase(config: InternalAxiosRequestConfig, id: string) {
    const purchase = purchases.find((p) => p.id === id)
    if (!purchase) fail(config, 404, { message: 'That purchase no longer exists.', code: 'NOT_FOUND' })
    return purchase!
}

function pendingPurchase(config: InternalAxiosRequestConfig, id: string) {
    const purchase = findPurchase(config, id)
    if (purchase.status !== 'pending') fail(config, 409, { message: `${purchase.code} has already been ${purchase.status}.`, code: 'PURCHASE_DECIDED' })
    return purchase
}

const costOk = (v: unknown): v is number => typeof v === 'number' && v > 0 && hasAtMostTwoDecimals(v)

function readPayment(payment: unknown, total: number, errors: Record<string, string>) {
    if (payment === null || payment === undefined) return null
    const { amount, method } = payment as { amount?: unknown; method?: unknown }
    if (typeof amount !== 'number' || amount < 0 || !hasAtMostTwoDecimals(amount)) errors.amountPaid = 'Check the amount paid'
    else if (amount > total) errors.amountPaid = `That is more than the total of ${formatNaira(total)}`
    else if (amount > 0 && !validMethod(method)) errors.method = 'Choose how it was paid'
    return amount !== 0 && typeof amount === 'number' ? { amount, method: method as PurchaseMethod } : null
}

function listPurchases(config: InternalAxiosRequestConfig) {
    const admin = isAdmin(config)
    const q = queryOf(config)
    const search = (q.search ?? '').toLowerCase()
    const rows = [...purchases]
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
        .filter(
            (p) =>
                (!search || [p.code, p.supplierName, p.reference, ...p.lines.map((l) => l.itemName)].some((v) => v.toLowerCase().includes(search))) &&
                (!q.status || p.status === q.status) &&
                // Staff are never told who is paid and who is not, so the filter does nothing for them.
                (!(admin && q.payment) || p.paymentStatus === q.payment),
        )
        .map((p) => show(p, admin))
    const sortable: (keyof Purchase & string)[] = admin ? ['purchasedOn', 'code', 'supplierName', 'total'] : ['purchasedOn', 'code', 'supplierName']
    return ok(config, paginate(config, rows, sortable))
}

function summary(config: InternalAxiosRequestConfig) {
    const admin = isAdmin(config)
    const approved = purchases.filter((p) => p.status === 'approved')
    const data: PurchaseSummary = {
        pending: purchases.filter((p) => p.status === 'pending').length,
        boughtThisMonth: admin ? round2(approved.filter((p) => p.purchasedOn.startsWith(today().slice(0, 7))).reduce((n, p) => n + (p.total ?? 0), 0)) : null,
        owedToSuppliers: admin ? round2(approved.reduce((n, p) => n + (p.balance ?? 0), 0)) : null,
    }
    return ok(config, data)
}

function listItems(config: InternalAxiosRequestConfig) {
    const admin = isAdmin(config)
    return ok(
        config,
        allItems()
            .filter((i) => i.active)
            .map(({ active: _active, ...item }) => ({ ...item, lastCost: admin ? item.lastCost : null })),
    )
}

function createPurchase(config: InternalAxiosRequestConfig) {
    const me = requireUser(config)
    const admin = me.role === 'admin'
    const { supplierId, purchasedOn, reference, lines, payment, note } = bodyOf(config)
    const errors: Record<string, string> = {}

    const supplier = typeof supplierId === 'string' ? supplierForPurchase(supplierId) : undefined
    if (!supplier || !supplier.active) errors.supplierId = 'Choose a supplier who is still active'
    if (!isDate(purchasedOn)) errors.purchasedOn = 'Choose the date'
    else if (purchasedOn > today()) errors.purchasedOn = 'The date cannot be in the future'

    const catalog = allItems()
    const picked: { item: Item; quantity: number; unitCost: number | null }[] = []
    const rows = Array.isArray(lines) ? (lines as { itemId?: unknown; quantity?: unknown; unitCost?: unknown }[]) : []
    if (rows.length === 0) errors.lines = 'Add at least one item'
    for (const row of rows) {
        const item = catalog.find((i) => i.id === row.itemId)
        const quantity = row.quantity
        if (!item || !item.active) errors.lines = 'One of the items is not available'
        else if (typeof quantity !== 'number' || !(quantity > 0)) errors.lines = `Check the quantity of ${item.name}`
        else if (item.unit === 'trips' ? !hasAtMostTwoDecimals(quantity) : !Number.isInteger(quantity)) errors.lines = `Check the quantity of ${item.name}`
        else if (picked.some((l) => l.item.id === item.id)) errors.lines = `${item.name} is listed twice`
        // Staff may not price anything; whatever cost they send is ignored.
        else if (admin && !costOk(row.unitCost)) errors.lines = `Check the cost of ${item.name}`
        else picked.push({ item, quantity, unitCost: admin ? (row.unitCost as number) : null })
        if (errors.lines) break
    }

    const total = round2(picked.reduce((n, l) => n + (l.unitCost === null ? 0 : lineAmount(l.unitCost, l.quantity)), 0))
    const paid = admin && !errors.lines ? readPayment(payment, total, errors) : null
    if (Object.keys(errors).length) fail(config, 422, { message: 'Check the highlighted fields.', errors })

    const code = `PUR-${String(purchases.length + 1).padStart(4, '0')}`
    const purchase = build(code, {
        purchasedOn: purchasedOn as string,
        supplierId: supplier!.id,
        reference: typeof reference === 'string' ? reference.trim() : '',
        lines: picked,
        note: typeof note === 'string' ? note.trim() : '',
        recordedBy: me.name,
    })
    purchase.createdAt = new Date().toISOString()
    for (const { item, quantity } of picked) {
        applyStockChange(item.id, quantity, { type: 'purchase', reference: code, detail: `Received from ${supplier!.name}`, performedBy: me.name })
    }
    if (admin) settle(purchase, new Map(), paid, me.name)
    purchases = [...purchases, purchase]
    return ok(config, show(purchase, admin), 201)
}

/** Prices the purchase, and then does what approval means for everyone else: we owe more, and material costs move. */
function settle(purchase: Purchase, costs: Map<string, number>, payment: { amount: number; method: PurchaseMethod } | null, by: string) {
    price(purchase, costs, payment, by, today())
    if ((purchase.balance ?? 0) > 0) addToSupplierOwed(purchase.supplierId, purchase.balance!)
    for (const line of purchase.lines) {
        if (line.itemId.startsWith('material:') && line.unitCost !== null) setMaterialUnitCost(line.itemId.slice('material:'.length), line.unitCost)
    }
}

function approvePurchase(config: InternalAxiosRequestConfig, { id }: Record<string, string>) {
    const me = requireAdmin(config, 'Only management can approve a purchase.')
    const purchase = pendingPurchase(config, id)
    const { lines, payment } = bodyOf(config)
    const errors: Record<string, string> = {}
    const costs = new Map<string, number>()
    for (const row of Array.isArray(lines) ? (lines as { itemId?: unknown; unitCost?: unknown }[]) : []) {
        if (typeof row.itemId === 'string' && costOk(row.unitCost)) costs.set(row.itemId, row.unitCost)
    }
    if (purchase.lines.some((l) => !costs.has(l.itemId))) errors.lines = 'Enter a cost for every item'
    const total = round2(purchase.lines.reduce((n, l) => n + lineAmount(costs.get(l.itemId) ?? 0, l.quantity), 0))
    const paid = errors.lines ? null : readPayment(payment, total, errors)
    if (Object.keys(errors).length) fail(config, 422, { message: 'Check the highlighted fields.', errors })
    settle(purchase, costs, paid, me.name)
    return ok(config, purchase)
}

function rejectPurchase(config: InternalAxiosRequestConfig, { id }: Record<string, string>) {
    const me = requireAdmin(config, 'Only management can reject a purchase.')
    const purchase = pendingPurchase(config, id)
    const catalog = allItems()
    const short = purchase.lines.filter((l) => (catalog.find((i) => i.id === l.itemId)?.stock ?? 0) < l.quantity)
    if (short.length) {
        fail(config, 409, { message: `Some of ${purchase.code} has already been used, so it cannot be taken back out of stock: ${short.map((l) => l.itemName).join(', ')}.`, code: 'STOCK_USED' })
    }
    for (const line of purchase.lines) {
        applyStockChange(line.itemId, -line.quantity, { type: 'purchase', reference: purchase.code, detail: `Purchase ${purchase.code} rejected`, performedBy: me.name })
    }
    purchase.status = 'rejected'
    purchase.decidedBy = me.name
    purchase.decidedOn = today()
    return ok(config, purchase)
}

function payPurchase(config: InternalAxiosRequestConfig, { id }: Record<string, string>) {
    const me = requireAdmin(config, 'Only management can record a payment to a supplier.')
    const purchase = findPurchase(config, id)
    if (purchase.status !== 'approved') fail(config, 409, { message: `${purchase.code} is ${purchase.status}, so it cannot take a payment.`, code: 'PURCHASE_NOT_APPROVED' })
    if ((purchase.balance ?? 0) <= 0) fail(config, 409, { message: `${purchase.code} is already fully paid.`, code: 'PURCHASE_PAID' })
    const { amount, method, note } = bodyOf(config)
    const errors: Record<string, string> = {}
    if (typeof amount !== 'number' || !(amount > 0) || !hasAtMostTwoDecimals(amount)) errors.amount = 'Check the amount paid'
    else if (amount > purchase.balance!) errors.amount = `Only ${formatNaira(purchase.balance!)} is still owed`
    if (!validMethod(method)) errors.method = 'Choose how it was paid'
    if (Object.keys(errors).length) fail(config, 422, { message: 'Check the highlighted fields.', errors })

    purchase.payments = [...purchase.payments, { id: `pp-${++paymentCount}`, amount: amount as number, method: method as PurchaseMethod, receivedOn: today(), receivedBy: me.name, note: typeof note === 'string' ? note.trim() : '' }]
    purchase.amountPaid = round2((purchase.amountPaid ?? 0) + (amount as number))
    purchase.balance = round2((purchase.total ?? 0) - purchase.amountPaid)
    purchase.paymentStatus = paymentStatusOf(purchase.total ?? 0, purchase.amountPaid)
    addToSupplierOwed(purchase.supplierId, -(amount as number))
    return ok(config, purchase)
}

export const purchasesRoutes: Route[] = [
    ['GET /purchases', listPurchases],
    ['GET /purchases/summary', summary],
    ['GET /purchases/items', listItems],
    ['POST /purchases', createPurchase],
    ['POST /purchases/:id/approve', approvePurchase],
    ['POST /purchases/:id/reject', rejectPurchase],
    ['POST /purchases/:id/payments', payPurchase],
]