import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import type { ListParams } from '@/lib/listParams'
import { createExpense, getExpenseSummary, listExpenses, updateExpense, voidExpense } from './expenses.api'
import type { ExpenseInput } from './types'

export const expenseKeys = {
    all: ['expenses'] as const,
    list: (params: ListParams) => ['expenses', 'list', params] as const,
    summary: ['expenses', 'summary'] as const,
}

export function useExpenseList(params: ListParams) {
    return useQuery({ queryKey: expenseKeys.list(params), queryFn: () => listExpenses(params), placeholderData: keepPreviousData })
}

export function useExpenseSummary() {
    return useQuery({ queryKey: expenseKeys.summary, queryFn: getExpenseSummary })
}

function useRefresh() {
    const queryClient = useQueryClient()
    return () => queryClient.invalidateQueries({ queryKey: expenseKeys.all })
}

export function useCreateExpense() {
    const refresh = useRefresh()
    return useMutation({ mutationFn: (input: ExpenseInput) => createExpense(input), onSuccess: refresh })
}

export function useUpdateExpense() {
    const refresh = useRefresh()
    return useMutation({ mutationFn: ({ id, input }: { id: string; input: ExpenseInput }) => updateExpense(id, input), onSuccess: refresh })
}

export function useVoidExpense() {
    const refresh = useRefresh()
    return useMutation({ mutationFn: ({ id, reason }: { id: string; reason: string }) => voidExpense(id, reason), onSuccess: refresh })
}