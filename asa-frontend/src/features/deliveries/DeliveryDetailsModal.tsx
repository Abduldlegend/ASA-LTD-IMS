import { Button, Modal, StatusBadge } from '@/components/ui'
import { formatDate, formatDateTime } from '@/lib/format'
import { ScheduleCell } from './DeliveryParts'
import type { Delivery } from './types'
import { canEdit, lineText } from './units'

function Fact({ label, children }: { label: string; children: React.ReactNode }) {
    return (
        <div>
            <dt className="text-xs text-text-muted">{label}</dt>
            <dd className="mt-0.5 text-sm">{children}</dd>
        </div>
    )
}

interface DeliveryDetailsModalProps {
    delivery: Delivery
    busy: boolean
    onEdit: (delivery: Delivery) => void
    onStart: (delivery: Delivery) => void
    onDelivered: (delivery: Delivery) => void
    onFail: (delivery: Delivery) => void
    onClose: () => void
}

/** One delivery in full, with the next step for its status. */
export function DeliveryDetailsModal({ delivery, busy, onEdit, onStart, onDelivered, onFail, onClose }: DeliveryDetailsModalProps) {
    const open = delivery.status === 'assigned' || delivery.status === 'in_transit'
    const done = delivery.status === 'delivered'
    return (
        <Modal
            open
            onClose={onClose}
            size="lg"
            title={delivery.code}
            description={`${delivery.customerName} · Sale ${delivery.saleCode}`}
            footer={
                <>
                    {open && (
                        <Button variant="ghost" className="mr-auto text-danger-600" disabled={busy} onClick={() => onFail(delivery)}>
                            Couldn’t deliver
                        </Button>
                    )}
                    {canEdit(delivery) && (
                        <Button variant="outline" disabled={busy} onClick={() => onEdit(delivery)}>
                            {delivery.status === 'failed' ? 'Reschedule' : 'Edit'}
                        </Button>
                    )}
                    {delivery.status === 'assigned' && (
                        <Button loading={busy} onClick={() => onStart(delivery)}>
                            Start trip
                        </Button>
                    )}
                    {delivery.status === 'in_transit' && (
                        <Button loading={busy} onClick={() => onDelivered(delivery)}>
                            Mark delivered
                        </Button>
                    )}
                    {done && <Button onClick={onClose}>Close</Button>}
                </>
            }
        >
            <div className="space-y-5">
                <dl className="grid grid-cols-2 gap-4 sm:grid-cols-3">
                    <Fact label="Status">
                        <StatusBadge group="delivery" status={delivery.status} />
                    </Fact>
                    <Fact label="Date">
                        <ScheduleCell delivery={delivery} />
                    </Fact>
                    <Fact label="Phone">{delivery.phone || '—'}</Fact>
                    <Fact label="Driver">{delivery.driverName || 'Not assigned'}</Fact>
                    <Fact label="Vehicle">{delivery.vehicle || '—'}</Fact>
                    {delivery.deliveredOn && <Fact label="Delivered on">{formatDate(delivery.deliveredOn)}</Fact>}
                    <div className="col-span-2 sm:col-span-3">
                        <Fact label="Address">{delivery.address || '—'}</Fact>
                    </div>
                </dl>

                {delivery.status === 'failed' && delivery.failureReason && (
                    <p role="note" className="rounded-md bg-danger-50 px-3 py-2 text-sm text-danger-600">
                        Last attempt failed: {delivery.failureReason}
                    </p>
                )}
                {delivery.note && (
                    <div>
                        <p className="text-xs text-text-muted">Note</p>
                        <p className="mt-0.5 text-sm">{delivery.note}</p>
                    </div>
                )}

                <div>
                    <h3 className="mb-2 text-sm font-medium">Goods</h3>
                    <ul className="divide-y divide-border rounded-md border border-border text-sm">
                        {delivery.lines.map((line) => (
                            <li key={line.productName} className="px-3 py-2">
                                {lineText(line)}
                            </li>
                        ))}
                    </ul>
                </div>

                <div>
                    <h3 className="mb-2 text-sm font-medium">History</h3>
                    <ol className="space-y-1.5 text-sm">
                        {delivery.history.map((event, i) => (
                            <li key={i} className="flex items-center gap-2">
                                <StatusBadge group="delivery" status={event.status} />
                                <span className="text-text-muted">
                                    {formatDateTime(event.at)} · {event.by}
                                </span>
                            </li>
                        ))}
                    </ol>
                </div>
            </div>
        </Modal>
    )
}