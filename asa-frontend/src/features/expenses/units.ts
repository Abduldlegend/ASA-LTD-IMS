import type { ExpenseCategory, ExpenseMethod } from './types'

export const CATEGORY_LABELS: Record<ExpenseCategory, string> = {
    fuel: 'Fuel and diesel',
    electricity: 'Electricity',
    repairs: 'Repairs and maintenance',
    transport: 'Transport',
    labour: 'Casual labour',
    rent: 'Rent',
    equipment: 'Equipment and tools',
    office: 'Office and admin',
    other: 'Other',
}

export const CATEGORIES = Object.keys(CATEGORY_LABELS) as ExpenseCategory[]

export const EXPENSE_METHODS: ExpenseMethod[] = ['cash', 'transfer']

export const PERIOD_OPTIONS = [
    { value: 'this_month', label: 'This month' },
    { value: 'last_month', label: 'Last month' },
]