import { Badge, Button, StatusBadge } from '@/components/ui'
import { METHOD_LABELS } from '@/features/sales/units'
import { cn } from '@/lib/cn'
import { formatDate, formatNaira } from '@/lib/format'
import type { Expense, ExpenseSummary } from './types'
import { CATEGORY_LABELS } from './units'

export function ExpenseName({ expense }: { expense: Expense }) {
    return (
        <div>
            <p className="num font-medium">{expense.code}</p>
            <p className="text-xs text-text-muted">{formatDate(expense.spentOn)}</p>
        </div>
    )
}

export function DescriptionCell({ expense }: { expense: Expense }) {
    return (
        <div className="max-w-72">
            <p>{expense.description}</p>
            {(expense.payee || expense.reference) && (
                <p className="truncate text-xs text-text-muted">
                    {[expense.payee, expense.reference && `Ref ${expense.reference}`].filter(Boolean).join(' · ')}
                </p>
            )}
        </div>
    )
}

export function CategoryCell({ expense }: { expense: Expense }) {
    return <Badge tone="neutral">{CATEGORY_LABELS[expense.category]}</Badge>
}

/** A voided amount is struck through, so nobody adds it up by eye. */
export function AmountCell({ expense }: { expense: Expense }) {
    return <span className={cn('num font-medium', expense.status === 'voided' && 'text-text-muted line-through')}>{formatNaira(expense.amount)}</span>
}

export const MethodCell = ({ expense }: { expense: Expense }) => <span>{METHOD_LABELS[expense.method]}</span>

export function StatusCell({ expense }: { expense: Expense }) {
    return <StatusBadge group="expense" status={expense.status} />
}

export interface ExpenseActionHandlers {
    onView: (expense: Expense) => void
}

export function ExpenseActions({ expense, onView }: ExpenseActionHandlers & { expense: Expense }) {
    return (
        <div className="flex justify-end">
            <Button variant="ghost" size="sm" onClick={() => onView(expense)} aria-label={`View ${expense.code}`}>
                View
            </Button>
        </div>
    )
}

/** This month's spending by category, as bars against the largest one. */
export function CategoryBreakdown({ rows }: { rows: ExpenseSummary['byCategory'] }) {
    if (rows.length === 0) return <p className="text-sm text-text-muted">Nothing has been spent this month yet.</p>
    const largest = Math.max(...rows.map((r) => r.amount))
    return (
        <ul className="space-y-3">
            {rows.map((row) => (
                <li key={row.category}>
                    <div className="flex items-baseline justify-between gap-3 text-sm">
                        <span>{CATEGORY_LABELS[row.category]}</span>
                        <span className="num font-medium">{formatNaira(row.amount)}</span>
                    </div>
                    <div className="mt-1 h-2 rounded-full bg-ink-100" aria-hidden>
                        <div className="h-2 rounded-full bg-ink-900" style={{ width: `${Math.max(2, (row.amount / largest) * 100)}%` }} />
                    </div>
                </li>
            ))}
        </ul>
    )
}