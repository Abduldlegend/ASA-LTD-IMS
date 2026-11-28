import { api } from '@/lib/api'
import { toApiQuery, type ListParams } from '@/lib/listParams'
import type { ApiSuccess, Paginated } from '@/types/api'
import type { Expense, ExpenseInput, ExpenseSummary } from './types'

export async function listExpenses(params: ListParams): Promise<Paginated<Expense>> {
    const response = await api.get<ApiSuccess<Paginated<Expense>>>('/expenses', { params: toApiQuery(params) })
    return response.data.data
}

export async function getExpenseSummary(): Promise<ExpenseSummary> {
    const response = await api.get<ApiSuccess<ExpenseSummary>>('/expenses/summary')
    return response.data.data
}

export async function createExpense(input: ExpenseInput): Promise<Expense> {
    const response = await api.post<ApiSuccess<Expense>>('/expenses', input)
    return response.data.data
}

/** Only an expense that has not been voided. */
export async function updateExpense(id: string, input: ExpenseInput): Promise<Expense> {
    const response = await api.patch<ApiSuccess<Expense>>(`/expenses/${id}`, input)
    return response.data.data
}

/** Expenses are never deleted. Voiding keeps the record, with who did it and why. */
export async function voidExpense(id: string, reason: string): Promise<Expense> {
    const response = await api.post<ApiSuccess<Expense>>(`/expenses/${id}/void`, { reason })
    return response.data.data
}