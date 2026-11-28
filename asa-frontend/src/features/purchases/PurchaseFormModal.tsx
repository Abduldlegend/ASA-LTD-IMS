import { zodResolver } from '@hookform/resolvers/zod'
import { Plus, Trash2, TriangleAlert } from 'lucide-react'
import { useId, useMemo, useState } from 'react'
import { useFieldArray, useForm, useWatch } from 'react-hook-form'
import { toast } from 'sonner'
import { Button, Input, Modal, Select, Textarea } from '@/components/ui'
import { quantityText } from '@/features/inventory/units'
import { todayISO } from '@/features/production/units'
import { METHOD_LABELS } from '@/features/sales/units'
import { applyApiError } from '@/lib/formErrors'
import { formatNaira } from '@/lib/format'
import { parseDecimal } from '@/lib/parseNumber'
import { purchaseFormSchema, purchaseTotal, toPurchaseInput, type PurchaseFormValues } from './schemas'
import { PURCHASE_METHODS } from './units'
import { useCreatePurchase, usePurchaseItems, useSupplierOptions } from './usePurchases'

const FIELDS = ['supplierId', 'purchasedOn', 'reference', 'lines', 'amountPaid', 'method', 'note'] as const

interface PurchaseFormModalProps {
    /** Management, who price the goods and say what was paid. Staff only say what arrived. */
    canPrice: boolean
    onClose: () => void
}

/** Records goods arriving from a supplier. They go into stock straight away. */
export function PurchaseFormModal({ canPrice, onClose }: PurchaseFormModalProps) {
    const formId = useId()
    const [formError, setFormError] = useState<string | null>(null)
    const [confirmDiscard, setConfirmDiscard] = useState(false)
    const create = useCreatePurchase()
    const items = usePurchaseItems(true)
    const suppliers = useSupplierOptions(true)

    const itemList = useMemo(() => items.data ?? [], [items.data])
    const lookup = useMemo(() => Object.fromEntries(itemList.map((i) => [i.id, i])), [itemList])
    const schema = useMemo(() => purchaseFormSchema(lookup, canPrice), [lookup, canPrice])

    const {
        register,
        handleSubmit,
        setError,
        setValue,
        control,
        formState: { errors, isDirty, isSubmitting },
    } = useForm<PurchaseFormValues>({
        resolver: zodResolver(schema),
        defaultValues: { supplierId: '', purchasedOn: todayISO(), reference: '', lines: [{ itemId: '', quantity: '', unitCost: '' }], amountPaid: '', method: 'cash', note: '' },
    })
    const { fields, append, remove } = useFieldArray({ control, name: 'lines' })
    const [rows, amountPaid] = useWatch({ control, name: ['lines', 'amountPaid'] })
    const total = purchaseTotal(rows ?? [])
    const paid = parseDecimal(amountPaid ?? '')
    const owed = canPrice && paid !== null && paid >= 0 && paid <= total ? total - paid : null
    const listError = errors.lines?.root?.message ?? errors.lines?.message

    const requestClose = () => {
        if (isSubmitting) return
        if (isDirty) setConfirmDiscard(true)
        else onClose()
    }

    const onSubmit = handleSubmit(async (values) => {
        setFormError(null)
        try {
            const purchase = await create.mutateAsync(toPurchaseInput(values, canPrice))
            toast.success(canPrice ? `${purchase.code} recorded and approved` : `${purchase.code} recorded. Management will price it.`)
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
            size="lg"
            title="Record purchase"
            description={canPrice ? 'The goods go into stock as soon as this is recorded.' : 'Say what arrived. The goods go into stock now, and management adds the prices.'}
            footer={
                confirmDiscard ? (
                    <>
                        <span className="mr-auto self-center text-sm text-ink-700">Discard this purchase?</span>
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
                            {isSubmitting ? 'Saving' : 'Record purchase'}
                        </Button>
                    </>
                )
            }
        >
            <form id={formId} onSubmit={onSubmit} noValidate className="space-y-5">
                {formError && (
                    <div role="alert" className="flex gap-2.5 rounded-md bg-danger-50 p-3 text-sm text-danger-600">
                        <TriangleAlert className="mt-0.5 size-4 shrink-0" aria-hidden />
                        {formError}
                    </div>
                )}

                <div className="grid gap-4 sm:grid-cols-2">
                    <Select
                        label="Supplier"
                        required
                        placeholder={suppliers.isPending ? 'Loading suppliers' : 'Choose a supplier'}
                        options={(suppliers.data?.items ?? []).map((s) => ({ value: s.id, label: `${s.name} (${s.code})` }))}
                        error={errors.supplierId?.message}
                        {...register('supplierId')}
                    />
                    <Input label="Date received" required type="date" max={todayISO()} error={errors.purchasedOn?.message} {...register('purchasedOn')} />
                </div>
                <Input label="Supplier’s invoice or waybill number" hint="Optional" autoComplete="off" error={errors.reference?.message} {...register('reference')} />

                <fieldset className="space-y-3">
                    <legend className="text-sm font-medium text-ink-900">Items</legend>
                    {fields.map((field, i) => {
                        const item = lookup[rows?.[i]?.itemId ?? '']
                        return (
                            <div key={field.id} className={canPrice ? 'grid gap-3 sm:grid-cols-[1fr_7rem_8rem_auto] sm:items-start' : 'grid gap-3 sm:grid-cols-[1fr_9rem_auto] sm:items-start'}>
                                <Select
                                    // Remounts when the item list arrives, so a chosen value is kept once its option exists.
                                    key={itemList.length}
                                    label={`Item ${i + 1}`}
                                    required
                                    placeholder={items.isPending ? 'Loading items' : 'Choose an item'}
                                    options={itemList.map((it) => ({ value: it.id, label: it.name }))}
                                    hint={item ? `In stock: ${quantityText(item.stock, item.unit)}` : undefined}
                                    error={errors.lines?.[i]?.itemId?.message}
                                    {...register(`lines.${i}.itemId`)}
                                />
                                <Input
                                    label={`Quantity ${i + 1}`}
                                    required
                                    inputMode="decimal"
                                    autoComplete="off"
                                    placeholder="0"
                                    hint={item ? `In ${item.unit}` : undefined}
                                    error={errors.lines?.[i]?.quantity?.message}
                                    {...register(`lines.${i}.quantity`)}
                                />
                                {canPrice && (
                                    <Input
                                        label={`Cost per unit ${i + 1}`}
                                        required
                                        inputMode="decimal"
                                        autoComplete="off"
                                        placeholder="0"
                                        hint={item?.lastCost ? `Last: ${formatNaira(item.lastCost)}` : undefined}
                                        error={errors.lines?.[i]?.unitCost?.message}
                                        {...register(`lines.${i}.unitCost`)}
                                    />
                                )}
                                {fields.length > 1 && (
                                    <Button variant="ghost" size="sm" className="sm:mt-7" onClick={() => remove(i)} aria-label={`Remove item ${i + 1}`}>
                                        <Trash2 className="size-4" aria-hidden />
                                    </Button>
                                )}
                            </div>
                        )
                    })}
                    {listError && <p className="text-sm text-danger-600">{listError}</p>}
                    <Button variant="outline" size="sm" onClick={() => append({ itemId: '', quantity: '', unitCost: '' })}>
                        <Plus className="size-4" aria-hidden /> Add item
                    </Button>
                </fieldset>

                {canPrice && (
                    <>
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
                    </>
                )}

                <Textarea label="Note" rows={2} hint="Optional. For example the driver’s name or the state of the load." error={errors.note?.message} {...register('note')} />
            </form>
        </Modal>
    )
}