import type { InternalAxiosRequestConfig } from 'axios'
import { format, parseISO, subDays, addDays } from 'date-fns'
import type { DeliverableSale, Delivery, DeliveryEvent, DeliveryLine, DeliveryStatus, DeliverySummary } from '@/features/deliveries/types'
import { isLate } from '@/features/deliveries/units'
import { isNigerianPhone } from '@/lib/phone'
import { customerForSale } from './customers'
import { requireUser } from './guards'
import { bodyOf, fail, ok, onMockReset, queryOf, type Route } from './http'
import { paginate } from './listing'
import { saleRecords } from './sales'

/**
 *   GET   /deliveries         ?page&pageSize&search&sortBy&sortOrder&status=pending|assigned|in_transit|delivered|failed -> Paginated<Delivery>
 *   GET   /deliveries/summary                                     -> DeliverySummary
 *   GET   /deliveries/sales                                       -> DeliverableSale[]
 *   POST  /deliveries         { saleId, scheduledFor, address, phone, driverName, vehicle, note } -> Delivery
 *   PATCH /deliveries/:id     { scheduledFor, address, phone, driverName, vehicle, note }          -> Delivery
 *   POST  /deliveries/:id/status { status: 'in_transit' | 'delivered' } | { status: 'failed', reason } -> Delivery
 *
 * A delivery belongs to one completed sale. Giving a driver and a vehicle makes it "assigned", otherwise it is
 * "pending". Assigned -> in transit -> delivered, or failed from either of the last two; a failed delivery can be
 * edited, which reopens it. A sale has at most one delivery that is open or done, so a failed one can be tried
 * again. Deliveries carry no money, so staff and management see the same thing. They do not touch stock: for now
 * it leaves at the sale. When "when stock leaves" becomes a setting, dispatch and delivery are where it would hook in.
 */

const iso = (d: Date) => format(d, 'yyyy-MM-dd')
const today = () => iso(new Date())
const isDate = (v: unknown): v is string => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(parseISO(v).getTime())
const text = (v: unknown) => (typeof v === 'string' ? v.trim() : '')

let deliveries: Delivery[] = []

type Seed = [saleCode: string, scheduledInDays: number, status: DeliveryStatus, driver: string, vehicle: string, reason?: string]

const SEEDS: Seed[] = [
    ['SAL-0002', -24, 'delivered', 'Musa Danjuma', 'Tipper KDN 421 XA'],
    ['SAL-0003', -21, 'delivered', 'Sani Abubakar', 'Truck ZRA 118 KD'],
    ['SAL-0006', -13, 'delivered', 'Musa Danjuma', 'Tipper KDN 421 XA'],
    ['SAL-0007', -11, 'failed', 'Sani Abubakar', 'Truck ZRA 118 KD', 'Nobody at the site'],
    ['SAL-0004', 0, 'delivered', 'Sani Abubakar', 'Truck ZRA 118 KD'],
    ['SAL-0008', -1, 'assigned', 'Musa Danjuma', 'Tipper KDN 421 XA'],
    ['SAL-0011', 0, 'in_transit', 'Sani Abubakar', 'Truck ZRA 118 KD'],
    ['SAL-0012', 1, 'pending', '', ''],
]

const STAFF = 'Aisha Bello'
const ADMIN = 'Abdulkadir Musa'

function linesOf(sale: { lines: { productName: string; unit: DeliveryLine['unit']; quantity: number }[] }): DeliveryLine[] {
    return sale.lines.map((l) => ({ productName: l.productName, unit: l.unit, quantity: l.quantity }))
}

function contactFor(customerId: string | null) {
    const customer = customerId ? customerForSale(customerId) : undefined
    return { phone: customer?.phone ?? '', address: customer?.address ?? '' }
}

function seed() {
    const sales = saleRecords()
    deliveries = SEEDS.map(([saleCode, days, status, driverName, vehicle, reason], i) => {
        const sale = sales.find((s) => s.code === saleCode)!
        const scheduledFor = iso(addDays(new Date(), days))
        const at = `${iso(subDays(parseISO(scheduledFor), 1))}T09:00:00.000Z`
        const trail: DeliveryStatus[] = ['pending', ...(driverName ? (['assigned'] as const) : []), ...(status === 'in_transit' || status === 'delivered' || status === 'failed' ? (['in_transit'] as const) : []), ...(status === 'delivered' || status === 'failed' ? [status] : [])]
        const history: DeliveryEvent[] = trail.map((s) => ({ status: s, at, by: i % 2 ? ADMIN : STAFF }))
        return {
            id: `d-${String(i + 1).padStart(4, '0')}`,
            code: `DEL-${String(i + 1).padStart(4, '0')}`,
            saleId: sale.id,
            saleCode,
            customerName: sale.customerName,
            ...contactFor(sale.customerId),
            lines: linesOf(sale),
            scheduledFor,
            driverName,
            vehicle,
            status,
            note: '',
            failureReason: reason ?? '',
            recordedBy: i % 2 ? ADMIN : STAFF,
            deliveredOn: status === 'delivered' ? scheduledFor : null,
            createdAt: at,
            history,
        }
    })
}
seed()
onMockReset(seed)

// ---------------------------------------------------------------- handlers

function findDelivery(config: InternalAxiosRequestConfig, id: string) {
    const delivery = deliveries.find((d) => d.id === id)
    if (!delivery) fail(config, 404, { message: 'That delivery no longer exists.', code: 'NOT_FOUND' })
    return delivery!
}

const blocksSale = (d: Delivery) => d.status !== 'failed'

function listDeliveries(config: InternalAxiosRequestConfig) {
    requireUser(config)
    const q = queryOf(config)
    const search = (q.search ?? '').toLowerCase()
    const rows = [...deliveries]
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
        .filter(
            (d) =>
                (!search || [d.code, d.saleCode, d.customerName, d.address, d.driverName, d.vehicle].some((v) => v.toLowerCase().includes(search))) &&
                (!q.status || d.status === q.status),
        )
    return ok(config, paginate(config, rows, ['scheduledFor', 'code', 'customerName', 'status']))
}

function summary(config: InternalAxiosRequestConfig) {
    requireUser(config)
    const data: DeliverySummary = {
        needsDriver: deliveries.filter((d) => d.status === 'pending').length,
        readyToGo: deliveries.filter((d) => d.status === 'assigned').length,
        onTheRoad: deliveries.filter((d) => d.status === 'in_transit').length,
        deliveredToday: deliveries.filter((d) => d.deliveredOn === today()).length,
        overdue: deliveries.filter((d) => isLate(d)).length,
    }
    return ok(config, data)
}

function deliverableSales(config: InternalAxiosRequestConfig) {
    requireUser(config)
    const taken = new Set(deliveries.filter(blocksSale).map((d) => d.saleId))
    const data: DeliverableSale[] = saleRecords()
        .filter((s) => s.status === 'completed' && !taken.has(s.id))
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
        .map((s) => ({ id: s.id, code: s.code, customerName: s.customerName, soldOn: s.soldOn, lines: linesOf(s), ...contactFor(s.customerId) }))
    return ok(config, data)
}

/** Checks the fields shared by creating and editing. Returns the cleaned values. */
function readFields(config: InternalAxiosRequestConfig, keepDate?: string) {
    const body = bodyOf(config)
    const errors: Record<string, string> = {}
    const scheduledFor = body.scheduledFor
    const address = text(body.address)
    const phone = text(body.phone)
    const driverName = text(body.driverName)
    const vehicle = text(body.vehicle)
    if (!isDate(scheduledFor)) errors.scheduledFor = 'Choose the delivery date'
    else if (scheduledFor < today() && scheduledFor !== keepDate) errors.scheduledFor = 'The delivery date cannot be in the past'
    if (address.length < 5) errors.address = 'Enter the delivery address'
    if (!isNigerianPhone(phone)) errors.phone = 'Enter a valid Nigerian phone number'
    if (driverName && !vehicle) errors.vehicle = 'Add the vehicle too, or clear the driver'
    if (vehicle && !driverName) errors.driverName = 'Add the driver too, or clear the vehicle'
    return { body, errors, values: { scheduledFor: scheduledFor as string, address, phone, driverName, vehicle, note: text(body.note) } }
}

const assignedOrPending = (d: { driverName: string; vehicle: string }): DeliveryStatus => (d.driverName && d.vehicle ? 'assigned' : 'pending')

function createDelivery(config: InternalAxiosRequestConfig) {
    const me = requireUser(config)
    const { body, errors, values } = readFields(config)
    const sale = saleRecords().find((s) => s.id === body.saleId)
    if (!sale) errors.saleId = 'Choose the sale to deliver'
    else if (sale.status !== 'completed') errors.saleId = `${sale.code} was cancelled, so there is nothing to deliver`
    else if (deliveries.some((d) => d.saleId === sale.id && blocksSale(d))) errors.saleId = `${sale.code} already has a delivery`
    if (Object.keys(errors).length) fail(config, 422, { message: 'Check the highlighted fields.', errors })

    const status = assignedOrPending(values)
    const at = new Date().toISOString()
    const code = `DEL-${String(deliveries.length + 1).padStart(4, '0')}`
    const delivery: Delivery = {
        id: `d-${code.slice(4)}`,
        code,
        saleId: sale!.id,
        saleCode: sale!.code,
        customerName: sale!.customerName,
        lines: linesOf(sale!),
        ...values,
        status,
        failureReason: '',
        recordedBy: me.name,
        deliveredOn: null,
        createdAt: at,
        history: [{ status: 'pending', at, by: me.name }, ...(status === 'assigned' ? [{ status, at, by: me.name }] : [])],
    }
    deliveries = [...deliveries, delivery]
    return ok(config, delivery, 201)
}

function updateDelivery(config: InternalAxiosRequestConfig, { id }: Record<string, string>) {
    const me = requireUser(config)
    const delivery = findDelivery(config, id)
    if (delivery.status === 'in_transit' || delivery.status === 'delivered') {
        fail(config, 409, { message: `${delivery.code} is ${delivery.status === 'delivered' ? 'already delivered' : 'on the road'}, so it can no longer be changed.`, code: 'DELIVERY_LOCKED' })
    }
    const { errors, values } = readFields(config, delivery.scheduledFor)
    if (Object.keys(errors).length) fail(config, 422, { message: 'Check the highlighted fields.', errors })
    const was = delivery.status
    Object.assign(delivery, values, { status: assignedOrPending(values) })
    if (was === 'failed') delivery.failureReason = ''
    if (delivery.status !== was) delivery.history = [...delivery.history, { status: delivery.status, at: new Date().toISOString(), by: me.name }]
    return ok(config, delivery)
}

function moveDelivery(config: InternalAxiosRequestConfig, { id }: Record<string, string>) {
    const me = requireUser(config)
    const delivery = findDelivery(config, id)
    const { status, reason } = bodyOf(config)
    const allowed: Record<string, DeliveryStatus[]> = { in_transit: ['assigned'], delivered: ['in_transit'], failed: ['assigned', 'in_transit'] }
    if (typeof status !== 'string' || !allowed[status]) fail(config, 422, { message: 'Choose what happened to the delivery.', errors: { status: 'Choose what happened to the delivery' } })
    if (!allowed[status as string].includes(delivery.status)) {
        fail(config, 409, { message: `${delivery.code} is ${delivery.status.replace('_', ' ')}, so it cannot be marked ${(status as string).replace('_', ' ')}.`, code: 'BAD_TRANSITION' })
    }
    if (status === 'failed' && text(reason).length < 3) fail(config, 422, { message: 'Say what went wrong.', errors: { reason: 'Say what went wrong' } })
    const at = new Date().toISOString()
    delivery.status = status as DeliveryStatus
    delivery.history = [...delivery.history, { status: delivery.status, at, by: me.name }]
    if (status === 'failed') delivery.failureReason = text(reason)
    if (status === 'delivered') delivery.deliveredOn = today()
    return ok(config, delivery)
}

export const deliveriesRoutes: Route[] = [
    ['GET /deliveries', listDeliveries],
    ['GET /deliveries/summary', summary],
    ['GET /deliveries/sales', deliverableSales],
    ['POST /deliveries', createDelivery],
    ['PATCH /deliveries/:id', updateDelivery],
    ['POST /deliveries/:id/status', moveDelivery],
]