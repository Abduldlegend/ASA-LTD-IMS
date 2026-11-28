import { Button, Modal } from '@/components/ui'
import { METHOD_LABELS } from '@/features/sales/units'
import { formatDate } from '@/lib/format'
import { AmountCell, StatusCell } from './ExpenseParts'
import type { Expense } from './types'
import { CATEGORY_LABELS } from './units'

function Fact({ label, children }: { label: string; children: React.ReactNode }) {
    return (
        <div>
            <dt className="text-xs text-text-muted">{label}</dt>
            <dd className="mt-0.5 text-sm">{children}</dd>
        </div>
    )
}

interface ExpenseDetailsModalProps {
    expense: Expense
    onEdit: (expense: Expense) => void
    onVoid: (expense: Expense) => void
    onClose: () => void
}

export function ExpenseDetailsModal({ expense, onEdit, onVoid, onClose }: ExpenseDetailsModalProps) {
    const voided = expense.status === 'voided'
    return (
        <Modal
            open
            onClose={onClose}
            size="md"
            title={expense.code}
            description={`${expense.description} · ${formatDate(expense.spentOn)}`}
            footer={
                voided ? (
                    <Button onClick={onClose}>Close</Button>
                ) : (
                    <>
                        <Button variant="ghost" className="mr-auto text-danger-600" onClick={() => onVoid(expense)}>
                            Void
                        </Button>
                        <Button onClick={() => onEdit(expense)}>Edit</Button>
                    </>
                )
            }
        >
            <div className="space-y-5">
                <dl className="grid grid-cols-2 gap-4 sm:grid-cols-3">
                    <Fact label="Amount">
                        <AmountCell expense={expense} />
                    </Fact>
                    <Fact label="Status">
                        <StatusCell expense={expense} />
                    </Fact>
                    <Fact label="Category">{CATEGORY_LABELS[expense.category]}</Fact>
                    <Fact label="Paid by">{METHOD_LABELS[expense.method]}</Fact>
                    <Fact label="Paid to">{expense.payee || '—'}</Fact>
                    <Fact label="Receipt number">{expense.reference || '—'}</Fact>
                    <Fact label="Recorded by">{expense.recordedBy}</Fact>
                </dl>
                {expense.note && (
                    <div>
                        <p className="text-xs text-text-muted">Note</p>
                        <p className="mt-0.5 text-sm">{expense.note}</p>
                    </div>
                )}
                {voided && (
                    <p role="note" className="rounded-md bg-ink-100 px-3 py-2 text-sm">
                        Voided by {expense.voidedBy}
                        {expense.voidedOn ? ` on ${formatDate(expense.voidedOn)}` : ''}: {expense.voidReason}
                    </p>
                )}
            </div>
        </Modal>
    )
}