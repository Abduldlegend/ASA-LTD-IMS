import { zodResolver } from '@hookform/resolvers/zod'
import { TriangleAlert } from 'lucide-react'
import { useId, useState } from 'react'
import { useForm } from 'react-hook-form'
import { toast } from 'sonner'
import { Button, Modal, Textarea } from '@/components/ui'
import { applyApiError } from '@/lib/formErrors'
import { failFormSchema, type FailFormValues } from './schemas'
import type { Delivery } from './types'
import { useMoveDelivery } from './useDeliveries'

/** The goods did not arrive. The reason is kept so the next attempt can be planned around it. */
export function FailDeliveryModal({ delivery, onClose }: { delivery: Delivery; onClose: () => void }) {
    const formId = useId()
    const [formError, setFormError] = useState<string | null>(null)
    const move = useMoveDelivery()
    const {
        register,
        handleSubmit,
        setError,
        formState: { errors, isSubmitting },
    } = useForm<FailFormValues>({ resolver: zodResolver(failFormSchema), defaultValues: { reason: '' } })

    const onSubmit = handleSubmit(async (values) => {
        setFormError(null)
        try {
            const done = await move.mutateAsync({ id: delivery.id, step: { status: 'failed', reason: values.reason } })
            toast.success(`${done.code} marked as failed`)
            onClose()
        } catch (e) {
            setFormError(applyApiError(e, ['reason'], setError))
        }
    })

    return (
        <Modal
            open
            onClose={isSubmitting ? () => { } : onClose}
            size="sm"
            title="Delivery failed"
            description={`${delivery.code} · ${delivery.customerName}`}
            footer={
                <>
                    <Button variant="outline" onClick={onClose} disabled={isSubmitting}>
                        Cancel
                    </Button>
                    <Button variant="danger" type="submit" form={formId} loading={isSubmitting}>
                        {isSubmitting ? 'Saving' : 'Mark as failed'}
                    </Button>
                </>
            }
        >
            <form id={formId} onSubmit={onSubmit} noValidate className="space-y-4">
                {formError && (
                    <div role="alert" className="flex gap-2.5 rounded-md bg-danger-50 p-3 text-sm text-danger-600">
                        <TriangleAlert className="mt-0.5 size-4 shrink-0" aria-hidden />
                        {formError}
                    </div>
                )}
                <Textarea label="What went wrong?" required rows={3} error={errors.reason?.message} {...register('reason')} />
                <p className="text-xs text-text-muted">You can reschedule it afterwards from the delivery’s details.</p>
            </form>
        </Modal>
    )
}