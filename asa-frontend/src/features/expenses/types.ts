export type ExpenseCategory = 'fuel' | 'electricity' | 'repairs' | 'transport' | 'labour' | 'rent' | 'equipment' | 'office' | 'other'

/** Recorded counts towards the totals. Voided never does, and stays on the list so nothing disappears silently. */
export type ExpenseStatus = 'recorded' | 'voided'

export type ExpenseMethod = 'cash' | 'transfer'

export interface Expense {
    id: string
    /** Made by the server, for example "EXP-0012". */
    code: string
    /** YYYY-MM-DD */
    spentOn: string
    category: ExpenseCategory
    description: string
    /** Naira. */
    amount: number
    method: ExpenseMethod
    /** Who was paid. */
    payee: string
    /** Receipt or invoice number, if there is one. */
    reference: string
    note: string
    status: ExpenseStatus
    recordedBy: string
    voidedBy: string | null
    /** YYYY-MM-DD */
    voidedOn: string | null
    voidReason: string
    createdAt: string
}

export interface ExpenseInput {
    spentOn: string
    category: ExpenseCategory
    description: string
    amount: number
    method: ExpenseMethod
    payee: string
    reference: string
    note: string
}

export interface ExpenseSummary {
    spentToday: number
    spentThisMonth: number
    spentLastMonth: number
    /** This month, largest first. Categories with nothing spent are left out. */
    byCategory: { category: ExpenseCategory; amount: number }[]
}