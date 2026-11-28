import { addDays, format } from 'date-fns'
import { describe, expect, it } from 'vitest'
import { deliveryFormSchema, failFormSchema, toDeliveryInput, toDeliveryUpdate } from './schemas'
import { canEdit, isLate } from './units'

const day = (n: number) => format(addDays(new Date(), n), 'yyyy-MM-dd')
const valid = { saleId: 's-0002', scheduledFor: day(1), address: '12 Rigasa Road, Kaduna', phone: '08031234567', driverName: '', vehicle: '', note: '' }
const messages = (schema: ReturnType<typeof deliveryFormSchema>, v: unknown) => schema.safeParse(v).error?.issues.map((i) => i.message)

describe('deliveryFormSchema', () => {
    const schema = deliveryFormSchema()

    it('accepts a delivery with no driver yet', () => {
        expect(schema.safeParse(valid).success).toBe(true)
    })

    it('needs a sale, an address and a phone number', () => {
        expect(messages(schema, { ...valid, saleId: '' })).toEqual(['Choose the sale to deliver'])
        expect(messages(schema, { ...valid, address: 'Kd' })).toEqual(['Enter the delivery address'])
        expect(messages(schema, { ...valid, phone: '123' })).toEqual(['Enter a valid Nigerian phone number'])
    })

    it('does not accept a date in the past', () => {
        expect(messages(schema, { ...valid, scheduledFor: day(-1) })).toEqual(['The delivery date cannot be in the past'])
        expect(schema.safeParse({ ...valid, scheduledFor: day(0) }).success).toBe(true)
    })

    it('wants the driver and the vehicle together', () => {
        expect(messages(schema, { ...valid, driverName: 'Sani' })).toEqual(['Add the vehicle too, or clear the driver'])
        expect(messages(schema, { ...valid, vehicle: 'ZRA 118 KD' })).toEqual(['Add the driver too, or clear the vehicle'])
        expect(schema.safeParse({ ...valid, driverName: 'Sani', vehicle: 'ZRA 118 KD' }).success).toBe(true)
    })

    it('lets an edited delivery keep a date that has since passed', () => {
        const past = day(-2)
        const editing = deliveryFormSchema({ editing: { scheduledFor: past } })
        expect(editing.safeParse({ ...valid, saleId: '', scheduledFor: past }).success).toBe(true)
        expect(messages(editing, { ...valid, saleId: '', scheduledFor: day(-1) })).toEqual(['The delivery date cannot be in the past'])
    })

    it('cleans the values and leaves the sale out of an update', () => {
        const values = { ...valid, address: '  12 Rigasa Road  ', driverName: ' Sani ', vehicle: ' ZRA 118 KD ' }
        expect(toDeliveryInput(values)).toMatchObject({ saleId: 's-0002', address: '12 Rigasa Road', driverName: 'Sani', vehicle: 'ZRA 118 KD' })
        expect(toDeliveryUpdate(values)).not.toHaveProperty('saleId')
    })
})

describe('failFormSchema and helpers', () => {
    it('wants a reason', () => {
        expect(failFormSchema.safeParse({ reason: ' ' }).success).toBe(false)
        expect(failFormSchema.safeParse({ reason: 'Nobody at the site' }).success).toBe(true)
    })

    it('knows what is late and what can still be edited', () => {
        expect(isLate({ status: 'assigned', scheduledFor: day(-1) })).toBe(true)
        expect(isLate({ status: 'in_transit', scheduledFor: day(-1) })).toBe(false)
        expect(isLate({ status: 'pending', scheduledFor: day(0) })).toBe(false)
        expect(canEdit({ status: 'failed' })).toBe(true)
        expect(canEdit({ status: 'in_transit' })).toBe(false)
        expect(canEdit({ status: 'delivered' })).toBe(false)
    })
})