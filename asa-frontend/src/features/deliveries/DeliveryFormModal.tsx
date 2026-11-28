import { zodResolver } from '@hookform/resolvers/zod'
import { TriangleAlert } from 'lucide-react'
import { useId, useMemo, useState } from 'react'
import { useForm } from 'react-hook-form'
import { toast } from 'sonner'
import { Button, Input, Modal, Select, Textarea } from '@/components/ui'
import { todayISO } from '@/features/production/units'
import { applyApiError } from '@/lib/formErrors'
import { formatDate } from '@/lib/format'
import { deliveryFormSchema, toDeliveryInput, toDeliveryUpdate, type DeliveryFormValues } from './schemas'
import type { Delivery } from './types'
import { lineText } from './units'
import { useCreateDelivery, useDeliverableSales, useUpdateDelivery } from './useDeliveries'

const FIELDS = ['saleId', 'scheduledFor', 'address', 'phone', 'driverName', 'vehicle', 'note'] as const

/** Arranges a delivery for a sale, or (with `delivery`) changes one. Editing a failed delivery reschedules it. */
export function DeliveryFormModal({ delivery, onClose }: { delivery?: Delivery; onClose: () => void }) {
    const formId = useId()
    const [formError, setFormError] = useState<string | null>(null)
    const [confirmDiscard, setConfirmDiscard] = useState(false)
    const create = useCreateDelivery()
    const update = useUpdateDelivery()
    const sales = useDeliverableSales(!delivery)
    const saleList = useMemo(() => sales.data ?? [], [sales.data])
    const rescheduling = delivery?.status === 'failed'
    const schema = useMemo(() => deliveryFormSchema(delivery ? { editing: { scheduledFor: delivery.scheduledFor } } : {}), [delivery])

    const {
        register,
        handleSubmit,
        setError,
        setValue,
        formState: { errors, isDirty, isSubmitting },
    } = useForm<DeliveryFormValues>({
        resolver: zodResolver(schema),
        defaultValues: {
            saleId: delivery?.saleId ?? '',
            scheduledFor: delivery?.scheduledFor ?? todayISO(),
            address: delivery?.address ?? '',
            phone: delivery?.phone ?? '',
            driverName: delivery?.driverName ?? '',
            vehicle: delivery?.vehicle ?? '',
            note: delivery?.note ?? '',
        },
    })

    /** Picking a sale fills in where it is going, which the person can still change. */
    const fillFromSale = (saleId: string) => {
        const sale = saleList.find((s) => s.id === saleId)
        if (!sale) return
        setValue('address', sale.address, { shouldDirty: true })
        setValue('phone', sale.phone, { shouldDirty: true })
    }

    const requestClose = () => {
        if (isSubmitting) return
        if (isDirty) setConfirmDiscard(true)
        else onClose()
    }

    const onSubmit = handleSubmit(async (values) => {
        setFormError(null)
        try {
            if (delivery) {
                const done = await update.mutateAsync({ id: delivery.id, input: toDeliveryUpdate(values) })
                toast.success(rescheduling ? `${done.code} rescheduled` : `${done.code} updated`)
            } else {
                const done = await create.mutateAsync(toDeliveryInput(values))
                toast.success(`${done.code} arranged`)
            }
            onClose()
        } catch (e) {
            setFormError(applyApiError(e, FIELDS, setError))
        }
    })

    const title = !delivery ? 'Arrange delivery' : rescheduling ? `Reschedule ${delivery.code}` : `Edit ${delivery.code}`
    const submitLabel = !delivery ? 'Arrange delivery' : rescheduling ? 'Reschedule' : 'Save changes'

    return (
        <Modal
            open
            onClose={requestClose}
            closeOnBackdrop={!isDirty}
            size="md"
            title={title}
            description={delivery ? `${delivery.customerName} · ${delivery.saleCode}` : 'Choose a sale, then say where and when it should go.'}
            footer={
                confirmDiscard ? (
                    <>
                        <span className="mr-auto self-center text-sm text-ink-700">Discard these changes?</span>
                        <Button variant="outline" onClick={() => setConfirmDiscard(false)}>
                            Keep editing
                        </Button>
                        <Button variant="danger" onClick={onClose}>
                            Discard
                        </Button>
                    </>
                ) : (
                    <>
                        <Button variant="outline" onClick={requestClose} disabled={isSubmitting}>
                            Cancel
                        </Button>
                        <Button type="submit" form={formId} loading={isSubmitting}>
                            {isSubmitting ? 'Saving' : submitLabel}
                        </Button>
                    </>
                )
            }
        >
            <form id={formId} onSubmit={onSubmit} noValidate className="space-y-4">
                {formError && (
                    <div role="alert" className="flex gap-2.5 rounded-md bg-danger-50 p-3 text-sm text-danger-600">
                        <TriangleAlert className="mt-0.5 size-4 shrink-0" aria-hidden />
                        {formError}
                    </div>
                )}

                {!delivery && (
                    <Select
                        // Remounts when the sales arrive, so a chosen value is kept once its option exists.
                        key={saleList.length}
                        label="Sale"
                        required
                        placeholder={sales.isPending ? 'Loading sales' : saleList.length === 0 ? 'Every sale already has a delivery' : 'Choose a sale'}
                        options={saleList.map((s) => ({ value: s.id, label: `${s.code} · ${s.customerName} · ${lineText(s.lines[0])}${s.lines.length > 1 ? ` + ${s.lines.length - 1} more` : ''}` }))}
                        hint={undefined}
                        error={errors.saleId?.message}
                        {...register('saleId', { onChange: (e) => fillFromSale(e.target.value) })}
                    />
                )}
                <Input label="Delivery date" required type="date" min={todayISO()} error={errors.scheduledFor?.message} {...register('scheduledFor')} />
                <Textarea label="Delivery address" required rows={2} error={errors.address?.message} {...register('address')} />
                <Input label="Phone to call" required type="tel" inputMode="tel" autoComplete="off" error={errors.phone?.message} {...register('phone')} />
                <div className="grid gap-4 sm:grid-cols-2">
                    <Input label="Driver" hint="Optional. Leave empty until one is chosen." autoComplete="off" error={errors.driverName?.message} {...register('driverName')} />
                    <Input label="Vehicle" hint="For example the plate number." autoComplete="off" error={errors.vehicle?.message} {...register('vehicle')} />
                </div>
                <Textarea label="Note" rows={2} hint="Optional. For example “Offload at the back gate”." error={errors.note?.message} {...register('note')} />
                {delivery && delivery.scheduledFor < todayISO() && <p className="text-xs text-text-muted">Planned for {formatDate(delivery.scheduledFor)}. Choose a new date to reschedule.</p>}
            </form>
        </Modal>
    )
}