import { z } from 'zod'
import { todayISO } from '@/features/production/units'
import { money } from '@/features/sales/schemas'
import { parseDecimal } from '@/lib/parseNumber'
import type { ExpenseInput } from './types'
import { CATEGORIES, EXPENSE_METHODS } from './units'

/** The amount stays as text while the form is open; toExpenseInput() converts it once it passes. */
export const expenseFormSchema = z.object({
    spentOn: z
        .string()
        .min(1, 'Choose the date')
        .refine((v) => v <= todayISO(), 'The date cannot be in the future'),
    category: z.enum(CATEGORIES, { error: 'Choose a category' }),
    description: z.string().trim().min(3, 'Say what it was for').max(120, 'Keep it under 120 characters'),
    amount: money('Enter the amount').refine((v) => (parseDecimal(v) ?? 1) > 0, 'The amount must be more than zero'),
    method: z.enum(EXPENSE_METHODS, { error: 'Choose how it was paid' }),
    payee: z.string().trim(),
    reference: z.string().trim(),
    note: z.string().trim(),
})

export type ExpenseFormValues = z.infer<typeof expenseFormSchema>

export const toExpenseInput = (v: ExpenseFormValues): ExpenseInput => ({
    spentOn: v.spentOn,
    category: v.category,
    description: v.description.trim(),
    amount: parseDecimal(v.amount)!,
    method: v.method,
    payee: v.payee.trim(),
    reference: v.reference.trim(),
    note: v.note.trim(),
})

export const voidFormSchema = z.object({ reason: z.string().trim().min(3, 'Say why, for example “Entered twice”') })
export type VoidFormValues = z.infer<typeof voidFormSchema>