import { useMemo } from 'react'
import { listColumns } from '@/components/data-table'
import { CustomerCell, DeliveryActions, DeliveryName, DriverCell, ItemsCell, ScheduleCell, StatusCell, type DeliveryActionHandlers } from './DeliveryParts'
import type { Delivery } from './types'

const col = listColumns<Delivery>()

export function useDeliveryColumns({ onView }: DeliveryActionHandlers) {
    return useMemo(
        () =>
            col.columns([
                col.accessor('code', { header: 'Delivery', cell: ({ row }) => <DeliveryName delivery={row.original} /> }),
                col.accessor('customerName', { header: 'Customer', cell: ({ row }) => <CustomerCell delivery={row.original} /> }),
                col.display({ id: 'items', header: 'Items', cell: ({ row }) => <ItemsCell delivery={row.original} /> }),
                col.accessor('scheduledFor', { header: 'Date', cell: ({ row }) => <ScheduleCell delivery={row.original} /> }),
                col.display({ id: 'driver', header: 'Driver', cell: ({ row }) => <DriverCell delivery={row.original} /> }),
                col.accessor('status', { header: 'Status', cell: ({ row }) => <StatusCell delivery={row.original} /> }),
                col.display({
                    id: 'actions',
                    header: () => <span className="sr-only">Actions</span>,
                    meta: { className: 'w-px whitespace-nowrap' },
                    cell: ({ row }) => <DeliveryActions delivery={row.original} onView={onView} />,
                }),
            ]),
        [onView],
    )
}