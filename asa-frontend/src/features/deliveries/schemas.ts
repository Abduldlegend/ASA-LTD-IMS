import { z } from 'zod'
import { todayISO } from '@/features/production/units'
import { isNigerianPhone } from '@/lib/phone'
import type { DeliveryInput, DeliveryUpdate } from './types'

interface Options {
    /** Editing keeps the sale fixed, and lets the date stay as it was even if it is now in the past. */
    editing?: { scheduledFor: string }
}

/** Driver and vehicle go together, so a half-filled pair is an error on the empty one. */
export const deliveryFormSchema = ({ editing }: Options = {}) =>
    z
        .object({
            saleId: editing ? z.string() : z.string().min(1, 'Choose the sale to deliver'),
            scheduledFor: z.string().min(1, 'Choose the delivery date'),
            address: z.string().trim().min(5, 'Enter the delivery address'),
            phone: z
                .string()
                .trim()
                .min(1, 'Enter a phone number for the driver to call')
                .refine((v) => v === '' || isNigerianPhone(v), 'Enter a valid Nigerian phone number'),
            driverName: z.string().trim(),
            vehicle: z.string().trim(),
            note: z.string().trim(),
        })
        .superRefine((v, ctx) => {
            if (v.scheduledFor && v.scheduledFor < todayISO() && v.scheduledFor !== editing?.scheduledFor) {
                ctx.addIssue({ code: 'custom', path: ['scheduledFor'], message: 'The delivery date cannot be in the past' })
            }
            if (v.driverName && !v.vehicle) ctx.addIssue({ code: 'custom', path: ['vehicle'], message: 'Add the vehicle too, or clear the driver' })
            if (v.vehicle && !v.driverName) ctx.addIssue({ code: 'custom', path: ['driverName'], message: 'Add the driver too, or clear the vehicle' })
        })

export type DeliveryFormValues = z.infer<ReturnType<typeof deliveryFormSchema>>

export const toDeliveryInput = (v: DeliveryFormValues): DeliveryInput => ({
    saleId: v.saleId,
    scheduledFor: v.scheduledFor,
    address: v.address.trim(),
    phone: v.phone.trim(),
    driverName: v.driverName.trim(),
    vehicle: v.vehicle.trim(),
    note: v.note.trim(),
})

export const toDeliveryUpdate = (v: DeliveryFormValues): DeliveryUpdate => {
    const { saleId: _saleId, ...rest } = toDeliveryInput(v)
    return rest
}

export const failFormSchema = z.object({ reason: z.string().trim().min(3, 'Say what went wrong, for example “Nobody at the site”') })
export type FailFormValues = z.infer<typeof failFormSchema>