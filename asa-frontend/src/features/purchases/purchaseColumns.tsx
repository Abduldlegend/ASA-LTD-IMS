import { useMemo } from 'react'
import { listColumns } from '@/components/data-table'
import { ItemsCell, PaymentCell, PurchaseActions, PurchaseName, StatusCell, SupplierCell, TotalCell, type PurchaseActionHandlers } from './PurchaseParts'
import type { Purchase } from './types'

const col = listColumns<Purchase>()

/** Staff get no Total or Payment column: they are never sent a cost. */
export function usePurchaseColumns(handlers: PurchaseActionHandlers, canSeeMoney: boolean) {
    const { onView, onApprove } = handlers
    return useMemo(
        () =>
            col.columns([
                col.accessor('purchasedOn', { header: 'Purchase', cell: ({ row }) => <PurchaseName purchase={row.original} /> }),
                col.accessor('supplierName', { header: 'Supplier', cell: ({ row }) => <SupplierCell purchase={row.original} /> }),
                col.display({ id: 'items', header: 'Items', cell: ({ row }) => <ItemsCell purchase={row.original} /> }),
                ...(canSeeMoney
                    ? [
                        col.accessor('total', { header: 'Total', meta: { align: 'right' }, cell: ({ row }) => <TotalCell purchase={row.original} /> }),
                        col.display({ id: 'payment', header: 'Payment', cell: ({ row }) => <PaymentCell purchase={row.original} /> }),
                    ]
                    : []),
                col.display({ id: 'status', header: 'Status', cell: ({ row }) => <StatusCell purchase={row.original} /> }),
                col.display({
                    id: 'actions',
                    header: () => <span className="sr-only">Actions</span>,
                    meta: { className: 'w-px whitespace-nowrap' },
                    cell: ({ row }) => <PurchaseActions purchase={row.original} canApprove={canSeeMoney} onView={onView} onApprove={onApprove} />,
                }),
            ]),
        [onView, onApprove, canSeeMoney],
    )
}