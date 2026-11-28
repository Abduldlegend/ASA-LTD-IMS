import { useMemo } from 'react'
import { listColumns } from '@/components/data-table'
import { AmountCell, CategoryCell, DescriptionCell, ExpenseActions, ExpenseName, MethodCell, StatusCell, type ExpenseActionHandlers } from './ExpenseParts'
import type { Expense } from './types'

const col = listColumns<Expense>()

export function useExpenseColumns({ onView }: ExpenseActionHandlers) {
    return useMemo(
        () =>
            col.columns([
                col.accessor('spentOn', { header: 'Expense', cell: ({ row }) => <ExpenseName expense={row.original} /> }),
                col.display({ id: 'description', header: 'What for', cell: ({ row }) => <DescriptionCell expense={row.original} /> }),
                col.accessor('category', { header: 'Category', cell: ({ row }) => <CategoryCell expense={row.original} /> }),
                col.accessor('amount', { header: 'Amount', meta: { align: 'right' }, cell: ({ row }) => <AmountCell expense={row.original} /> }),
                col.display({ id: 'method', header: 'Paid by', cell: ({ row }) => <MethodCell expense={row.original} /> }),
                col.display({ id: 'status', header: 'Status', cell: ({ row }) => <StatusCell expense={row.original} /> }),
                col.display({
                    id: 'actions',
                    header: () => <span className="sr-only">Actions</span>,
                    meta: { className: 'w-px whitespace-nowrap' },
                    cell: ({ row }) => <ExpenseActions expense={row.original} onView={onView} />,
                }),
            ]),
        [onView],
    )
}