import { addDays, format } from 'date-fns'
import { describe, expect, it } from 'vitest'
import { expenseFormSchema, toExpenseInput, voidFormSchema } from './schemas'

const day = (n: number) => format(addDays(new Date(), n), 'yyyy-MM-dd')
const valid = { spentOn: day(0), category: 'fuel' as const, description: 'Diesel for the generator', amount: '125000', method: 'cash' as const, payee: '', reference: '', note: '' }
const messages = (v: unknown) => expenseFormSchema.safeParse(v).error?.issues.map((i) => i.message)

describe('expenseFormSchema', () => {
    it('accepts a complete expense', () => {
        expect(expenseFormSchema.safeParse(valid).success).toBe(true)
    })

    it('needs a category, a description and an amount', () => {
        expect(messages({ ...valid, category: undefined })).toEqual(['Choose a category'])
        expect(messages({ ...valid, description: 'ab' })).toEqual(['Say what it was for'])
        expect(messages({ ...valid, amount: '' })?.[0]).toBe('Enter the amount')
    })

    it('checks the amount', () => {
        expect(messages({ ...valid, amount: 'abc' })).toEqual(['Enter the amount as a number'])
        expect(messages({ ...valid, amount: '0' })).toEqual(['The amount must be more than zero'])
        expect(messages({ ...valid, amount: '10.555' })).toEqual(['Use at most two decimal places'])
        expect(expenseFormSchema.safeParse({ ...valid, amount: '1,250.50' }).success).toBe(true)
    })

    it('does not accept a date in the future', () => {
        expect(messages({ ...valid, spentOn: day(1) })).toEqual(['The date cannot be in the future'])
    })

    it('converts the amount to a number and trims the text', () => {
        expect(toExpenseInput({ ...valid, amount: '1,250.50', payee: '  Total  ' })).toMatchObject({ amount: 1250.5, payee: 'Total' })
    })
})

describe('voidFormSchema', () => {
    it('wants a reason', () => {
        expect(voidFormSchema.safeParse({ reason: ' ' }).success).toBe(false)
        expect(voidFormSchema.safeParse({ reason: 'Entered twice' }).success).toBe(true)
    })
})