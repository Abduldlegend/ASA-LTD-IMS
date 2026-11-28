import { Button, Modal } from '@/components/ui'
import { METHOD_LABELS } from '@/features/sales/units'
import { formatDate, formatNaira } from '@/lib/format'
import { PaymentCell, StatusCell } from './PurchaseParts'
import type { Purchase } from './types'
import { describeLine } from './units'

function Fact({ label, children }: { label: string; children: React.ReactNode }) {
    return (
        <div>
            <dt className="text-xs text-text-muted">{label}</dt>
            <dd className="mt-0.5 text-sm">{children}</dd>
        </div>
    )
}

interface PurchaseDetailsModalProps {
    purchase: Purchase
    canManage: boolean
    onApprove: (purchase: Purchase) => void
    onReject: (purchase: Purchase) => void
    onPay: (purchase: Purchase) => void
    onClose: () => void
}

/** One purchase in full. Management also see the costs and payments, and can decide a pending one. */
export function PurchaseDetailsModal({ purchase, canManage, onApprove, onReject, onPay, onClose }: PurchaseDetailsModalProps) {
    const pending = purchase.status === 'pending'
    const owes = purchase.status === 'approved' && (purchase.balance ?? 0) > 0
    const priced = purchase.total !== null
    return (
        <Modal
            open
            onClose={onClose}
            size="lg"
            title={purchase.code}
            description={`${purchase.supplierName} · ${formatDate(purchase.purchasedOn)}`}
            footer={
                <>
                    {canManage && pending && (
                        <Button variant="ghost" className="mr-auto text-danger-600" onClick={() => onReject(purchase)}>
                            Reject
                        </Button>
                    )}
                    {canManage && owes && (
                        <Button variant="outline" onClick={() => onPay(purchase)}>
                            Pay supplier
                        </Button>
                    )}
                    {canManage && pending && <Button onClick={() => onApprove(purchase)}>Approve</Button>}
                    {!(canManage && pending) && <Button onClick={onClose}>Close</Button>}
                </>
            }
        >
            <div className="space-y-5">
                <dl className="grid grid-cols-2 gap-4 sm:grid-cols-3">
                    <Fact label="Status">
                        <StatusCell purchase={purchase} />
                    </Fact>
                    {canManage && (
                        <Fact label="Payment">
                            <PaymentCell purchase={purchase} />
                        </Fact>
                    )}
                    <Fact label="Recorded by">{purchase.recordedBy}</Fact>
                    {purchase.reference && <Fact label="Supplier’s reference">{purchase.reference}</Fact>}
                    {purchase.decidedBy && purchase.decidedOn && (
                        <Fact label={purchase.status === 'rejected' ? 'Rejected by' : 'Approved by'}>
                            {purchase.decidedBy} · {formatDate(purchase.decidedOn)}
                        </Fact>
                    )}
                </dl>

                {purchase.note && (
                    <div>
                        <p className="text-xs text-text-muted">Note</p>
                        <p className="mt-0.5 text-sm">{purchase.note}</p>
                    </div>
                )}

                <div>
                    <h3 className="mb-2 text-sm font-medium">Items</h3>
                    <div className="overflow-x-auto rounded-md border border-border">
                        <table className="w-full text-sm">
                            <thead className="bg-ink-100 text-left text-xs text-text-muted">
                                <tr>
                                    <th className="px-3 py-2 font-medium">Item</th>
                                    {canManage && <th className="px-3 py-2 text-right font-medium">Cost per unit</th>}
                                    {canManage && <th className="px-3 py-2 text-right font-medium">Amount</th>}
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-border">
                                {purchase.lines.map((line) => (
                                    <tr key={line.itemId}>
                                        <td className="px-3 py-2">{describeLine(line)}</td>
                                        {canManage && <td className="num px-3 py-2 text-right">{line.unitCost === null ? '—' : formatNaira(line.unitCost)}</td>}
                                        {canManage && <td className="num px-3 py-2 text-right">{line.lineTotal === null ? '—' : formatNaira(line.lineTotal)}</td>}
                                    </tr>
                                ))}
                            </tbody>
                            {canManage && priced && (
                                <tfoot className="border-t border-border">
                                    <tr className="font-medium">
                                        <td className="px-3 py-2" colSpan={2}>
                                            Total
                                        </td>
                                        <td className="num px-3 py-2 text-right">{formatNaira(purchase.total!)}</td>
                                    </tr>
                                    <tr>
                                        <td className="px-3 py-2" colSpan={2}>
                                            Paid
                                        </td>
                                        <td className="num px-3 py-2 text-right">{formatNaira(purchase.amountPaid ?? 0)}</td>
                                    </tr>
                                    {(purchase.balance ?? 0) > 0 && (
                                        <tr className="font-medium">
                                            <td className="px-3 py-2" colSpan={2}>
                                                Still owed
                                            </td>
                                            <td className="num px-3 py-2 text-right">{formatNaira(purchase.balance!)}</td>
                                        </tr>
                                    )}
                                </tfoot>
                            )}
                        </table>
                    </div>
                    {pending && <p className="mt-2 text-xs text-text-muted">The goods are already in stock. This purchase is waiting for management to add what it cost.</p>}
                    {purchase.status === 'rejected' && <p className="mt-2 text-xs text-text-muted">This purchase was rejected, and its goods were taken back out of stock.</p>}
                </div>

                {canManage && priced && (
                    <div>
                        <h3 className="mb-2 text-sm font-medium">Payments</h3>
                        {purchase.payments.length === 0 ? (
                            <p className="text-sm text-text-muted">Nothing has been paid yet.</p>
                        ) : (
                            <ul className="divide-y divide-border rounded-md border border-border text-sm">
                                {purchase.payments.map((p) => (
                                    <li key={p.id} className="flex items-start justify-between gap-3 px-3 py-2">
                                        <div>
                                            <p>
                                                {METHOD_LABELS[p.method]} · {formatDate(p.receivedOn)}
                                            </p>
                                            <p className="text-xs text-text-muted">
                                                Paid by {p.receivedBy}
                                                {p.note ? ` · ${p.note}` : ''}
                                            </p>
                                        </div>
                                        <span className="num font-medium">{formatNaira(p.amount)}</span>
                                    </li>
                                ))}
                            </ul>
                        )}
                    </div>
                )}
            </div>
        </Modal>
    )
}