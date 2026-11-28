import { Button, StatusBadge } from '@/components/ui'
import { formatDate } from '@/lib/format'
import type { Delivery } from './types'
import { isLate, lineText } from './units'

export function DeliveryName({ delivery }: { delivery: Delivery }) {
    return (
        <div>
            <p className="num font-medium">{delivery.code}</p>
            <p className="num text-xs text-text-muted">Sale {delivery.saleCode}</p>
        </div>
    )
}

export function CustomerCell({ delivery }: { delivery: Delivery }) {
    return (
        <div className="max-w-64">
            <p>{delivery.customerName}</p>
            <p className="truncate text-xs text-text-muted">{delivery.address}</p>
        </div>
    )
}

export function ItemsCell({ delivery }: { delivery: Delivery }) {
    const [first, ...rest] = delivery.lines
    return (
        <div>
            <p>{lineText(first)}</p>
            {rest.length > 0 && <p className="text-xs text-text-muted">+ {rest.length} more {rest.length === 1 ? 'item' : 'items'}</p>}
        </div>
    )
}

export function ScheduleCell({ delivery }: { delivery: Delivery }) {
    return (
        <div>
            <p>{formatDate(delivery.scheduledFor)}</p>
            {isLate(delivery) && <p className="text-xs font-medium text-danger-600">Late</p>}
        </div>
    )
}

export function DriverCell({ delivery }: { delivery: Delivery }) {
    if (!delivery.driverName) return <span className="text-xs text-text-muted">Not assigned</span>
    return (
        <div>
            <p>{delivery.driverName}</p>
            <p className="text-xs text-text-muted">{delivery.vehicle}</p>
        </div>
    )
}

export function StatusCell({ delivery }: { delivery: Delivery }) {
    return (
        <div className="flex flex-col items-start gap-1">
            <StatusBadge group="delivery" status={delivery.status} />
            {delivery.status === 'failed' && delivery.failureReason && <span className="max-w-48 text-xs text-text-muted">{delivery.failureReason}</span>}
        </div>
    )
}

export interface DeliveryActionHandlers {
    onView: (delivery: Delivery) => void
}

export function DeliveryActions({ delivery, onView }: DeliveryActionHandlers & { delivery: Delivery }) {
    return (
        <div className="flex justify-end">
            <Button variant="ghost" size="sm" onClick={() => onView(delivery)} aria-label={`View ${delivery.code}`}>
                View
            </Button>
        </div>
    )
}