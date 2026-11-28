import type { InternalAxiosRequestConfig } from 'axios'
import { format, parseISO, subDays, subMonths } from 'date-fns'
import type { Expense, ExpenseCategory, ExpenseMethod, ExpenseSummary } from '@/features/expenses/types'
import { CATEGORIES, CATEGORY_LABELS, EXPENSE_METHODS } from '@/features/expenses/units'
import { hasAtMostTwoDecimals } from '@/lib/parseNumber'
import { requireAdmin } from './guards'
import { bodyOf, fail, ok, onMockReset, queryOf, type Route } from './http'
import { paginate } from './listing'

/**
 *   GET   /expenses         ?page&pageSize&search&sortBy&sortOrder&category&period=this_month|last_month&status=recorded|voided -> Paginated<Expense>
 *   GET   /expenses/summary                                  -> ExpenseSummary
 *   POST  /expenses         { spentOn, category, description, amount, method, payee, reference, note } -> Expense
 *   PATCH /expenses/:id     (the same fields)                -> Expense
 *   POST  /expenses/:id/void { reason }                      -> Expense
 *
 * Management only, every route: expenses are money, and the screen is not offered to staff. An expense is never
 * deleted. Voiding keeps it, with who voided it and why, and takes it out of every total. A voided expense
 * cannot be edited or voided again. Edits are allowed on an expense that is still recorded.
 */

const iso = (d: Date) => format(d, 'yyyy-MM-dd')
const today = () => iso(new Date())
const isDate = (v: unknown): v is string => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(parseISO(v).getTime())
const text = (v: unknown) => (typeof v === 'string' ? v.trim() : '')
const FORBIDDEN = 'Only management can see or change expenses.'

let expenses: Expense[] = []

type Seed = [daysAgo: number, category: ExpenseCategory, description: string, amount: number, method: ExpenseMethod, payee: string, reference: string, voidReason?: string]

/** Oldest first, so the numbers run EXP-0001 upwards. Nothing is dated today, so "spent today" starts at zero. */
const SEEDS: Seed[] = [
    [58, 'rent', 'Yard rent, quarter', 450_000, 'transfer', 'Alhaji Garba', 'RC-2201'],
    [52, 'electricity', 'Electricity bill', 86_400, 'transfer', 'Kaduna Electric', 'KE-88412'],
    [47, 'repairs', 'Block machine vibrator motor', 135_000, 'cash', 'Dauda Machine Works', ''],
    [41, 'fuel', 'Diesel for generator, 200 litres', 240_000, 'cash', 'Total Rigasa', 'T-3391'],
    [36, 'labour', 'Casual loaders, two days', 28_000, 'cash', '', ''],
    [30, 'transport', 'Tipper hire to Kakuri quarry', 60_000, 'cash', 'Sani Haulage', ''],
    [26, 'electricity', 'Electricity bill', 91_250, 'transfer', 'Kaduna Electric', 'KE-91003'],
    [22, 'fuel', 'Diesel for generator, 150 litres', 180_000, 'cash', 'Total Rigasa', 'T-3558'],
    [19, 'equipment', 'Wheelbarrows and shovels', 54_500, 'cash', 'Kawo Market', ''],
    [15, 'office', 'Printer paper and ink', 18_700, 'cash', '', ''],
    [11, 'repairs', 'Mixer belt replaced', 42_000, 'cash', 'Dauda Machine Works', '', 'Entered twice'],
    [11, 'repairs', 'Mixer belt replaced', 42_000, 'cash', 'Dauda Machine Works', 'DMW-77'],
    [8, 'labour', 'Casual loaders, three days', 42_000, 'cash', '', ''],
    [5, 'fuel', 'Diesel for generator, 100 litres', 125_000, 'cash', 'Total Rigasa', 'T-3702'],
    [2, 'transport', 'Delivery fuel top-up for the tipper', 35_000, 'cash', '', ''],
    [1, 'other', 'Security guard allowance', 20_000, 'transfer', 'Yusuf Ibrahim', ''],
]

const ADMIN = 'Abdulkadir Musa'

function seed() {
    expenses = SEEDS.map(([daysAgo, category, description, amount, method, payee, reference, voidReason], i) => {
        const spentOn = iso(subDays(new Date(), daysAgo))
        return {
            id: `e-${String(i + 1).padStart(4, '0')}`,
            code: `EXP-${String(i + 1).padStart(4, '0')}`,
            spentOn,
            category,
            description,
            amount,
            method,
            payee,
            reference,
            note: '',
            status: voidReason ? 'voided' : 'recorded',
            recordedBy: ADMIN,
            voidedBy: voidReason ? ADMIN : null,
            voidedOn: voidReason ? spentOn : null,
            voidReason: voidReason ?? '',
            createdAt: `${spentOn}T12:00:00.000Z`,
        }
    })
}
seed()
onMockReset(seed)

// ---------------------------------------------------------------- handlers

const live = () => expenses.filter((e) => e.status === 'recorded')
const monthOf = (d: Date) => format(d, 'yyyy-MM')
const sum = (rows: Expense[]) => Math.round(rows.reduce((n, e) => n + e.amount, 0) * 100) / 100

function findExpense(config: InternalAxiosRequestConfig, id: string) {
    const expense = expenses.find((e) => e.id === id)
    if (!expense) fail(config, 404, { message: 'That expense no longer exists.', code: 'NOT_FOUND' })
    return expense!
}

function listExpenses(config: InternalAxiosRequestConfig) {
    requireAdmin(config, FORBIDDEN)
    const q = queryOf(config)
    const search = (q.search ?? '').toLowerCase()
    const period = q.period === 'this_month' ? monthOf(new Date()) : q.period === 'last_month' ? monthOf(subMonths(new Date(), 1)) : null
    const rows = [...expenses]
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
        .filter(
            (e) =>
                (!search || [e.code, e.description, e.payee, e.reference, CATEGORY_LABELS[e.category]].some((v) => v.toLowerCase().includes(search))) &&
                (!q.category || e.category === q.category) &&
                (!period || e.spentOn.startsWith(period)) &&
                (!q.status || e.status === q.status),
        )
    return ok(config, paginate(config, rows, ['spentOn', 'code', 'category', 'amount']))
}

function summary(config: InternalAxiosRequestConfig) {
    requireAdmin(config, FORBIDDEN)
    const thisMonth = live().filter((e) => e.spentOn.startsWith(monthOf(new Date())))
    const byCategory = CATEGORIES.map((category) => ({ category, amount: sum(thisMonth.filter((e) => e.category === category)) }))
        .filter((row) => row.amount > 0)
        .sort((a, b) => b.amount - a.amount)
    const data: ExpenseSummary = {
        spentToday: sum(live().filter((e) => e.spentOn === today())),
        spentThisMonth: sum(thisMonth),
        spentLastMonth: sum(live().filter((e) => e.spentOn.startsWith(monthOf(subMonths(new Date(), 1))))),
        byCategory,
    }
    return ok(config, data)
}

function readFields(config: InternalAxiosRequestConfig) {
    const body = bodyOf(config)
    const errors: Record<string, string> = {}
    const { spentOn, category, amount, method } = body
    const description = text(body.description)
    if (!isDate(spentOn)) errors.spentOn = 'Choose the date'
    else if (spentOn > today()) errors.spentOn = 'The date cannot be in the future'
    if (!CATEGORIES.includes(category as ExpenseCategory)) errors.category = 'Choose a category'
    if (description.length < 3 || description.length > 120) errors.description = 'Say what it was for, in under 120 characters'
    if (typeof amount !== 'number' || !(amount > 0) || !hasAtMostTwoDecimals(amount)) errors.amount = 'Check the amount'
    if (!EXPENSE_METHODS.includes(method as ExpenseMethod)) errors.method = 'Choose how it was paid'
    if (Object.keys(errors).length) fail(config, 422, { message: 'Check the highlighted fields.', errors })
    return {
        spentOn: spentOn as string,
        category: category as ExpenseCategory,
        description,
        amount: amount as number,
        method: method as ExpenseMethod,
        payee: text(body.payee),
        reference: text(body.reference),
        note: text(body.note),
    }
}

function createExpense(config: InternalAxiosRequestConfig) {
    const me = requireAdmin(config, FORBIDDEN)
    const values = readFields(config)
    const code = `EXP-${String(expenses.length + 1).padStart(4, '0')}`
    const expense: Expense = {
        id: `e-${code.slice(4)}`,
        code,
        ...values,
        status: 'recorded',
        recordedBy: me.name,
        voidedBy: null,
        voidedOn: null,
        voidReason: '',
        createdAt: new Date().toISOString(),
    }
    expenses = [...expenses, expense]
    return ok(config, expense, 201)
}

function updateExpense(config: InternalAxiosRequestConfig, { id }: Record<string, string>) {
    requireAdmin(config, FORBIDDEN)
    const expense = findExpense(config, id)
    if (expense.status === 'voided') fail(config, 409, { message: `${expense.code} has been voided, so it can no longer be changed.`, code: 'EXPENSE_VOIDED' })
    Object.assign(expense, readFields(config))
    return ok(config, expense)
}

function voidExpense(config: InternalAxiosRequestConfig, { id }: Record<string, string>) {
    const me = requireAdmin(config, FORBIDDEN)
    const expense = findExpense(config, id)
    if (expense.status === 'voided') fail(config, 409, { message: `${expense.code} is already voided.`, code: 'EXPENSE_VOIDED' })
    const reason = text(bodyOf(config).reason)
    if (reason.length < 3) fail(config, 422, { message: 'Say why it is being voided.', errors: { reason: 'Say why it is being voided' } })
    Object.assign(expense, { status: 'voided', voidedBy: me.name, voidedOn: today(), voidReason: reason })
    return ok(config, expense)
}

export const expensesRoutes: Route[] = [
    ['GET /expenses', listExpenses],
    ['GET /expenses/summary', summary],
    ['POST /expenses', createExpense],
    ['PATCH /expenses/:id', updateExpense],
    ['POST /expenses/:id/void', voidExpense],
]