import { zodResolver } from '@hookform/resolvers/zod'
import { TriangleAlert } from 'lucide-react'
import { useId, useState } from 'react'
import { useForm } from 'react-hook-form'
import { toast } from 'sonner'
import { Button, Input, Modal, Select, Textarea } from '@/components/ui'
import { todayISO } from '@/features/production/units'
import { METHOD_LABELS } from '@/features/sales/units'
import { applyApiError } from '@/lib/formErrors'
import { expenseFormSchema, toExpenseInput, type ExpenseFormValues } from './schemas'
import type { Expense } from './types'
import { CATEGORIES, CATEGORY_LABELS, EXPENSE_METHODS } from './units'
import { useCreateExpense, useUpdateExpense } from './useExpenses'

const FIELDS = ['spentOn', 'category', 'description', 'amount', 'method', 'payee', 'reference', 'note'] as const

/** Records money spent, or (with `expense`) corrects one that has not been voided. */
export function ExpenseFormModal({ expense, onClose }: { expense?: Expense; onClose: () => void }) {
    const formId = useId()
    const [formError, setFormError] = useState<string | null>(null)
    const [confirmDiscard, setConfirmDiscard] = useState(false)
    const create = useCreateExpense()
    const update = useUpdateExpense()

    const {
        register,
        handleSubmit,
        setError,
        formState: { errors, isDirty, isSubmitting },
    } = useForm<ExpenseFormValues>({
        resolver: zodResolver(expenseFormSchema),
        defaultValues: {
            spentOn: expense?.spentOn ?? todayISO(),
            category: expense?.category,
            description: expense?.description ?? '',
            amount: expense ? String(expense.amount) : '',
            method: expense?.method ?? 'cash',
            payee: expense?.payee ?? '',
            reference: expense?.reference ?? '',
            note: expense?.note ?? '',
        },
    })

    const requestClose = () => {
        if (isSubmitting) return
        if (isDirty) setConfirmDiscard(true)
        else onClose()
    }

    const onSubmit = handleSubmit(async (values) => {
        setFormError(null)
        try {
            const input = toExpenseInput(values)
            if (expense) {
                const done = await update.mutateAsync({ id: expense.id, input })
                toast.success(`${done.code} updated`)
            } else {
                const done = await create.mutateAsync(input)
                toast.success(`${done.code} recorded`)
            }
            onClose()
        } catch (e) {
            setFormError(applyApiError(e, FIELDS, setError))
        }
    })

    return (
        <Modal
            open
            onClose={requestClose}
            closeOnBackdrop={!isDirty}
            size="md"
            title={expense ? `Edit ${expense.code}` : 'Record expense'}
            description={expense ? 'Correct what was entered. The change is kept on the record.' : 'Money spent on the business that is not a purchase from a supplier.'}
            footer={
                confirmDiscard ? (
                    <>
                        <span className="mr-auto self-center text-sm text-ink-700">Discard this expense?</span>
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
                            {isSubmitting ? 'Saving' : expense ? 'Save changes' : 'Record expense'}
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
                <div className="grid gap-4 sm:grid-cols-2">
                    <Input label="Date" required type="date" max={todayISO()} error={errors.spentOn?.message} {...register('spentOn')} />
                    <Select
                        label="Category"
                        required
                        placeholder="Choose a category"
                        options={CATEGORIES.map((c) => ({ value: c, label: CATEGORY_LABELS[c] }))}
                        error={errors.category?.message}
                        {...register('category')}
                    />
                </div>
                <Input label="What was it for?" required autoComplete="off" placeholder="For example, diesel for the generator" error={errors.description?.message} {...register('description')} />
                <div className="grid gap-4 sm:grid-cols-2">
                    <Input label="Amount" required inputMode="decimal" autoComplete="off" placeholder="0" error={errors.amount?.message} {...register('amount')} />
                    <Select label="Paid by" required options={EXPENSE_METHODS.map((m) => ({ value: m, label: METHOD_LABELS[m] }))} error={errors.method?.message} {...register('method')} />
                </div>
                <div className="grid gap-4 sm:grid-cols-2">
                    <Input label="Paid to" hint="Optional" autoComplete="off" error={errors.payee?.message} {...register('payee')} />
                    <Input label="Receipt number" hint="Optional" autoComplete="off" error={errors.reference?.message} {...register('reference')} />
                </div>
                <Textarea label="Note" rows={2} hint="Optional" error={errors.note?.message} {...register('note')} />
            </form>
        </Modal>
    )
}