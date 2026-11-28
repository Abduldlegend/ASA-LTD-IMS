import { describe, expect, it } from 'vitest'
import { approveFormSchema, costProblem, paidProblem, purchaseFormSchema, purchaseTotal, quantityProblem, toApproveInput, toPurchaseInput } from './schemas'

const items = { 'material:m-1': { name: 'Cement', unit: 'bags' as const }, 'material:m-2': { name: 'Sharp sand', unit: 'trips' as const } }
const line = (over = {}) => ({ itemId: 'material:m-1', quantity: '100', unitCost: '9200', ...over })
const valid = { supplierId: 's-1', purchasedOn: '2026-01-01', reference: '', lines: [line()], amountPaid: '920000', method: 'transfer' as const, note: '' }
const priced = purchaseFormSchema(items, true)
const unpriced = purchaseFormSchema(items, false)
const messages = (schema: typeof priced, v: unknown) => schema.safeParse(v).error?.issues.map((i) => i.message)

describe('purchaseFormSchema for management', () => {
    it('accepts a priced purchase that is paid in full', () => {
        expect(priced.safeParse(valid).success).toBe(true)
    })

    it('needs a cost on every item, and an amount paid', () => {
        expect(messages(priced, { ...valid, lines: [line({ unitCost: '' })] })).toEqual(['Enter the cost per unit'])
        expect(messages(priced, { ...valid, amountPaid: '' })).toEqual(['Enter the amount paid, or 0 if nothing was paid'])
    })

    it('does not accept paying more than the total', () => {
        expect(messages(priced, { ...valid, amountPaid: '1000000' })).toEqual(['That is more than the total of ₦920,000.00'])
        expect(priced.safeParse({ ...valid, amountPaid: '0' }).success).toBe(true)
    })

    it('takes whole bags but part loads of sand', () => {
        expect(messages(priced, { ...valid, lines: [line({ quantity: '2.5' })] })).toEqual(['Enter a whole number'])
        expect(priced.safeParse({ ...valid, lines: [line({ itemId: 'material:m-2', quantity: '7.5', unitCost: '28000' })], amountPaid: '0' }).success).toBe(true)
        expect(messages(priced, { ...valid, lines: [line({ itemId: 'material:m-2', quantity: '7.555' })] })).toEqual(['Use at most two decimal places'])
    })

    it('refuses an item listed twice', () => {
        expect(messages(priced, { ...valid, lines: [line(), line()] })).toEqual(['This item is already listed'])
    })
})

describe('purchaseFormSchema for staff', () => {
    it('asks for no cost and no payment', () => {
        expect(unpriced.safeParse({ ...valid, lines: [line({ unitCost: '' })], amountPaid: '' }).success).toBe(true)
    })

    it('sends no costs and no payment, whatever was typed', () => {
        const input = toPurchaseInput({ ...valid, amountPaid: '5000' }, false)
        expect(input.payment).toBeNull()
        expect(input.lines).toEqual([{ itemId: 'material:m-1', quantity: 100 }])
    })

    it('sends the costs and payment for management', () => {
        const input = toPurchaseInput(valid, true)
        expect(input.lines).toEqual([{ itemId: 'material:m-1', quantity: 100, unitCost: 9200 }])
        expect(input.payment).toEqual({ amount: 920000, method: 'transfer' })
    })
})

describe('approveFormSchema', () => {
    const schema = approveFormSchema([50])
    it('wants a cost and checks the payment against what it comes to', () => {
        const base = { lines: [{ itemId: 'x', unitCost: '9500' }], amountPaid: '475000', method: 'cash' as const }
        expect(schema.safeParse(base).success).toBe(true)
        expect(schema.safeParse({ ...base, lines: [{ itemId: 'x', unitCost: '' }] }).error?.issues[0].message).toBe('Enter the cost per unit')
        expect(schema.safeParse({ ...base, amountPaid: '475001' }).error?.issues[0].message).toBe('That is more than the total of ₦475,000.00')
        expect(toApproveInput({ ...base, amountPaid: '0' }).payment).toBeNull()
    })
})

describe('helpers', () => {
    it('describe what is wrong', () => {
        expect(quantityProblem('bags', '0')).toBe('The quantity must be more than zero')
        expect(costProblem('abc')).toBe('Enter the cost as a number')
        expect(paidProblem('10', 5)).toMatch(/more than the total/)
    })

    it('adds up only the lines that are filled in', () => {
        expect(purchaseTotal([{ quantity: '100', unitCost: '9200' }, { quantity: '5', unitCost: '' }, { quantity: '', unitCost: '3' }])).toBe(920000)
    })
})