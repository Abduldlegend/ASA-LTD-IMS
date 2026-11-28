import { zodResolver } from '@hookform/resolvers/zod'
import { TriangleAlert } from 'lucide-react'
import { useId, useState } from 'react'
import { useForm } from 'react-hook-form'
import { toast } from 'sonner'
import { Button, Modal, Textarea } from '@/components/ui'
import { applyApiError } from '@/lib/formErrors'
import { formatNaira } from '@/lib/format'
import { voidFormSchema, type VoidFormValues } from './schemas'
import type { Expense } from './types'
import { useVoidExpense } from './useExpenses'

/** An expense is never deleted. Voiding takes it out of the totals and keeps who did it and why. */
export function VoidExpenseModal({ expense, onClose }: { expense: Expense; onClose: () => void }) {
    const formId = useId()
    const [formError, setFormError] = useState<string | null>(null)
    const voidIt = useVoidExpense()
    const {
        register,
        handleSubmit,
        setError,
        formState: { errors, isSubmitting },
    } = useForm<VoidFormValues>({ resolver: zodResolver(voidFormSchema), defaultValues: { reason: '' } })

    const onSubmit = handleSubmit(async ({ reason }) => {
        setFormError(null)
        try {
            const done = await voidIt.mutateAsync({ id: expense.id, reason })
            toast.success(`${done.code} voided`)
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
            title="Void this expense?"
            description={`${expense.code} · ${expense.description} · ${formatNaira(expense.amount)}`}
            footer={
                <>
                    <Button variant="outline" onClick={onClose} disabled={isSubmitting}>
                        Keep it
                    </Button>
                    <Button variant="danger" type="submit" form={formId} loading={isSubmitting}>
                        {isSubmitting ? 'Saving' : 'Void expense'}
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
                <Textarea label="Why is it being voided?" required rows={3} error={errors.reason?.message} {...register('reason')} />
                <p className="text-xs text-text-muted">It stops counting in the totals. This cannot be undone.</p>
            </form>
        </Modal>
    )
}