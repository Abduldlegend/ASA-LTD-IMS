import { Plus, Wallet } from 'lucide-react'
import { useCallback, useState } from 'react'
import { DataTable, FilterSelect, ListToolbar, SearchInput } from '@/components/data-table'
import { Button, Card, CardHeader, KpiTile, PageHeader } from '@/components/ui'
import { ExpenseDetailsModal } from '@/features/expenses/ExpenseDetailsModal'
import { ExpenseFormModal } from '@/features/expenses/ExpenseFormModal'
import { AmountCell, CategoryBreakdown, CategoryCell, DescriptionCell, ExpenseActions, ExpenseName, StatusCell } from '@/features/expenses/ExpenseParts'
import { VoidExpenseModal } from '@/features/expenses/VoidExpenseModal'
import { useExpenseColumns } from '@/features/expenses/expenseColumns'
import type { Expense } from '@/features/expenses/types'
import { CATEGORIES, CATEGORY_LABELS, PERIOD_OPTIONS } from '@/features/expenses/units'
import { useExpenseList, useExpenseSummary } from '@/features/expenses/useExpenses'
import { useListParams } from '@/hooks/useListParams'
import { formatNaira } from '@/lib/format'
import { hasActiveFilters, type ListSchema } from '@/lib/listParams'

const SCHEMA: ListSchema = {
    sortable: ['spentOn', 'code', 'category', 'amount'],
    filters: { category: CATEGORIES, period: ['this_month', 'last_month'], status: ['recorded', 'voided'] },
    defaultSort: { id: 'spentOn', desc: true },
}

type Dialog = { kind: 'new' } | { kind: 'view'; expense: Expense } | { kind: 'edit'; expense: Expense } | { kind: 'void'; expense: Expense } | null

/** Management only: the route is guarded in config/navigation.ts and the API must refuse everyone else too. */
export function ExpensesPage() {
    const list = useListParams(SCHEMA)
    const { params } = list
    const query = useExpenseList(params)
    const summary = useExpenseSummary()
    const [dialog, setDialog] = useState<Dialog>(null)

    const onView = useCallback((expense: Expense) => setDialog({ kind: 'view', expense }), [])
    const columns = useExpenseColumns({ onView })
    const closeDialog = () => setDialog(null)

    const s = summary.data
    const money = (n?: number) => (n === undefined ? '—' : formatNaira(n))
    const top = s?.byCategory[0]

    return (
        <>
            <PageHeader
                title="Expenses"
                description="Money spent running the business, apart from what is bought from suppliers"
                actions={
                    <Button onClick={() => setDialog({ kind: 'new' })}>
                        <Plus className="size-4" aria-hidden /> Record expense
                    </Button>
                }
            />

            <div className="mb-5 grid gap-3 sm:grid-cols-3">
                <KpiTile label="Spent today" value={money(s?.spentToday)} note="Recorded expenses" />
                <KpiTile label="Spent this month" value={money(s?.spentThisMonth)} note={s ? `${formatNaira(s.spentLastMonth)} last month` : undefined} />
                <KpiTile label="Biggest category" value={top ? CATEGORY_LABELS[top.category] : '—'} note={top ? `${formatNaira(top.amount)} this month` : 'Nothing spent this month'} />
            </div>

            <Card className="mb-5">
                <CardHeader title="This month by category" />
                <div className="p-5">{s ? <CategoryBreakdown rows={s.byCategory} /> : <p className="text-sm text-text-muted">Loading…</p>}</div>
            </Card>

            <ListToolbar active={hasActiveFilters(params)} onClear={list.clearAll}>
                <SearchInput label="Search expenses" placeholder="Search number, what for, who was paid or receipt" value={params.search} onChange={list.setSearch} />
                <FilterSelect
                    label="Filter by category"
                    allLabel="All categories"
                    value={params.filters.category ?? ''}
                    options={CATEGORIES.map((c) => ({ value: c, label: CATEGORY_LABELS[c] }))}
                    onChange={(v) => list.setFilter('category', v)}
                />
                <FilterSelect label="Filter by period" allLabel="Any date" value={params.filters.period ?? ''} options={PERIOD_OPTIONS} onChange={(v) => list.setFilter('period', v)} />
                <FilterSelect
                    label="Filter by status"
                    allLabel="All expenses"
                    value={params.filters.status ?? ''}
                    options={[
                        { value: 'recorded', label: 'Recorded' },
                        { value: 'voided', label: 'Voided' },
                    ]}
                    onChange={(v) => list.setFilter('status', v)}
                />
            </ListToolbar>

            <DataTable
                caption="Expenses"
                noun="expenses"
                columns={columns}
                rows={query.data?.items}
                total={query.data?.total ?? 0}
                params={params}
                getRowId={(expense) => expense.id}
                onPageChange={list.setPage}
                onPageSizeChange={list.setPageSize}
                onSortChange={list.setSort}
                onClearFilters={list.clearAll}
                isPending={query.isPending}
                isError={query.isError}
                isFetching={query.isFetching}
                onRetry={() => query.refetch()}
                empty={{
                    icon: Wallet,
                    title: 'No expenses yet',
                    description: 'Record what is spent on fuel, repairs, wages and the rest, so profit can be worked out properly.',
                    action: <Button onClick={() => setDialog({ kind: 'new' })}>Record expense</Button>,
                }}
                mobileCard={(expense) => (
                    <div className="space-y-2.5">
                        <div className="flex items-start justify-between gap-3">
                            <ExpenseName expense={expense} />
                            <AmountCell expense={expense} />
                        </div>
                        <DescriptionCell expense={expense} />
                        <div className="flex flex-wrap items-center gap-3">
                            <CategoryCell expense={expense} />
                            <StatusCell expense={expense} />
                        </div>
                        <ExpenseActions expense={expense} onView={onView} />
                    </div>
                )}
            />

            {dialog?.kind === 'new' && <ExpenseFormModal onClose={closeDialog} />}
            {dialog?.kind === 'edit' && <ExpenseFormModal expense={dialog.expense} onClose={closeDialog} />}
            {dialog?.kind === 'void' && <VoidExpenseModal expense={dialog.expense} onClose={closeDialog} />}
            {dialog?.kind === 'view' && (
                <ExpenseDetailsModal
                    expense={dialog.expense}
                    onEdit={(expense) => setDialog({ kind: 'edit', expense })}
                    onVoid={(expense) => setDialog({ kind: 'void', expense })}
                    onClose={closeDialog}
                />
            )}
        </>
    )
}