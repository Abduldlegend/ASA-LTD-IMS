import { zodResolver } from '@hookform/resolvers/zod'
import { TriangleAlert } from 'lucide-react'
import { useId, useMemo, useState } from 'react'
import { useForm, useWatch } from 'react-hook-form'
import { toast } from 'sonner'
import { Button, Input, Modal, Select } from '@/components/ui'
import { lineAmount, METHOD_LABELS, round2 } from '@/features/sales/units'
import { applyApiError } from '@/lib/formErrors'
import { formatNaira } from '@/lib/format'
import { parseDecimal } from '@/lib/parseNumber'
import { approveFormSchema, toApproveInput, type ApproveFormValues } from './schemas'
import type { Purchase, PurchaseItem } from './types'
import { describeLine, PURCHASE_METHODS } from './units'
import { useApprovePurchase } from './usePurchases'

/** Management put a price on goods that staff recorded, say what was paid, and approve the purchase. */
export function ApprovePurchaseModal({ purchase, items, onClose }: { purchase: Purchase; items: PurchaseItem[]; onClose: () => void }) {
    const formId = useId()
    const [formError, setFormError] = useState<string | null>(null)
    const approve = useApprovePurchase()
    const schema = useMemo(() => approveFormSchema(purchase.lines.map((l) => l.quantity)), [purchase])
    const lastCost = (itemId: string) => items.find((i) => i.id === itemId)?.lastCost ?? null

    const {
        register,
        handleSubmit,
        setError,
        setValue,
        control,
        formState: { errors, isSubmitting },
    } = useForm<ApproveFormValues>({
        resolver: zodResolver(schema),
        defaultValues: { lines: purchase.lines.map((l) => ({ itemId: l.itemId, unitCost: '' })), amountPaid: '', method: 'cash' },
    })
    const [rows, amountPaid] = useWatch({ control, name: ['lines', 'amountPaid'] })
    const total = round2(
        (rows ?? []).reduce((sum, r, i) => {
            const cost = parseDecimal(r.unitCost)
            return cost !== null && cost > 0 ? sum + lineAmount(cost, purchase.lines[i].quantity) : sum
        }, 0),
    )
    const paid = parseDecimal(amountPaid ?? '')
    const owed = paid !== null && paid >= 0 && paid <= total ? total - paid : null

    const onSubmit = handleSubmit(async (values) => {
        setFormError(null)
        try {
            const done = await approve.mutateAsync({ id: purchase.id, input: toApproveInput(values) })
            toast.success(`${done.code} approved`)
            onClose()
        } catch (e) {
            setFormError(applyApiError(e, ['lines', 'amountPaid', 'method'], setError))
        }
    })

    return (
        <Modal
            open
            onClose={isSubmitting ? () => { } : onClose}
            size="lg"
            title={`Approve ${purchase.code}`}
            description={`${purchase.supplierName}. The goods are already in stock. Add what each cost and what was paid.`}
            footer={
                <>
                    <Button variant="outline" onClick={onClose} disabled={isSubmitting}>
                        Cancel
                    </Button>
                    <Button type="submit" form={formId} loading={isSubmitting}>
                        {isSubmitting ? 'Saving' : 'Approve'}
                    </Button>
                </>
            }
        >
            <form id={formId} onSubmit={onSubmit} noValidate className="space-y-5">
                {formError && (
                    <div role="alert" className="flex gap-2.5 rounded-md bg-danger-50 p-3 text-sm text-danger-600">
                        <TriangleAlert className="mt-0.5 size-4 shrink-0" aria-hidden />
                        {formError}
                    </div>
                )}

                <div className="space-y-3">
                    {purchase.lines.map((line, i) => (
                        <div key={line.itemId} className="grid gap-3 sm:grid-cols-[1fr_10rem] sm:items-start">
                            <div>
                                <p className="text-sm font-medium text-ink-900">Received</p>
                                <p className="mt-1.5 flex min-h-10 items-center text-sm">{describeLine(line)}</p>
                            </div>
                            <Input
                                label={`Cost per unit ${i + 1}`}
                                required
                                inputMode="decimal"
                                autoComplete="off"
                                placeholder="0"
                                hint={lastCost(line.itemId) ? `Last: ${formatNaira(lastCost(line.itemId)!)}` : undefined}
                                error={errors.lines?.[i]?.unitCost?.message}
                                {...register(`lines.${i}.unitCost`)}
                            />
                        </div>
                    ))}
                    {errors.lines?.root?.message ?? errors.lines?.message ? <p className="text-sm text-danger-600">{errors.lines?.root?.message ?? errors.lines?.message}</p> : null}
                </div>

                <div className="flex items-baseline justify-between rounded-md bg-ink-100 px-3 py-2.5">
                    <span className="text-sm text-ink-700">Total</span>
                    <strong className="num text-lg" aria-live="polite">
                        {formatNaira(total)}
                    </strong>
                </div>

                <div className="grid gap-4 sm:grid-cols-2">
                    <div>
                        <Input label="Amount paid now" required inputMode="decimal" autoComplete="off" placeholder="0" hint="Enter 0 if all of it is on credit." error={errors.amountPaid?.message} {...register('amountPaid')} />
                        <Button variant="ghost" size="sm" className="mt-1" disabled={total <= 0} onClick={() => setValue('amountPaid', String(total), { shouldDirty: true, shouldValidate: true })}>
                            Paid in full
                        </Button>
                    </div>
                    <Select label="Paid by" required options={PURCHASE_METHODS.map((m) => ({ value: m, label: METHOD_LABELS[m] }))} error={errors.method?.message} {...register('method')} />
                </div>
                {owed !== null && owed > 0 && (
                    <p aria-live="polite" className="rounded-md bg-warning-50 px-3 py-2 text-sm text-ink-900">
                        <strong className="num">{formatNaira(owed)}</strong> will be added to what you owe this supplier.
                    </p>
                )}
            </form>
        </Modal>
    )
}