import { Plus, ShoppingCart } from 'lucide-react'
import { useCallback, useState } from 'react'
import { toast } from 'sonner'
import { DataTable, FilterSelect, ListToolbar, SearchInput } from '@/components/data-table'
import { Button, ConfirmDialog, KpiTile, PageHeader } from '@/components/ui'
import { canApprovePurchases } from '@/config/permissions'
import { ApprovePurchaseModal } from '@/features/purchases/ApprovePurchaseModal'
import { PayPurchaseModal } from '@/features/purchases/PayPurchaseModal'
import { PurchaseDetailsModal } from '@/features/purchases/PurchaseDetailsModal'
import { PurchaseFormModal } from '@/features/purchases/PurchaseFormModal'
import { ItemsCell, PaymentCell, PurchaseActions, PurchaseName, StatusCell, SupplierCell, TotalCell } from '@/features/purchases/PurchaseParts'
import { usePurchaseColumns } from '@/features/purchases/purchaseColumns'
import type { Purchase } from '@/features/purchases/types'
import { usePurchaseItems, usePurchaseList, usePurchaseSummary, useRejectPurchase } from '@/features/purchases/usePurchases'
import { useCurrentUser } from '@/hooks/useCurrentUser'
import { useListParams } from '@/hooks/useListParams'
import { toApiError } from '@/lib/apiError'
import { formatNaira } from '@/lib/format'
import { hasActiveFilters, type ListSchema } from '@/lib/listParams'

const SCHEMA: ListSchema = {
    sortable: ['purchasedOn', 'code', 'supplierName', 'total'],
    filters: { status: ['pending', 'approved', 'rejected'], payment: ['paid', 'partial', 'unpaid'] },
    defaultSort: { id: 'purchasedOn', desc: true },
}

type Dialog = { kind: 'new' } | { kind: 'view'; purchase: Purchase } | { kind: 'approve'; purchase: Purchase } | { kind: 'reject'; purchase: Purchase } | { kind: 'pay'; purchase: Purchase } | null

export function PurchasesPage() {
    const { role } = useCurrentUser()
    const canManage = canApprovePurchases(role)
    const list = useListParams(SCHEMA)
    const { params } = list
    const query = usePurchaseList(params)
    const summary = usePurchaseSummary()
    const items = usePurchaseItems(canManage)
    const reject = useRejectPurchase()
    const [dialog, setDialog] = useState<Dialog>(null)

    const onView = useCallback((purchase: Purchase) => setDialog({ kind: 'view', purchase }), [])
    const onApprove = useCallback((purchase: Purchase) => setDialog({ kind: 'approve', purchase }), [])
    const columns = usePurchaseColumns({ onView, onApprove }, canManage)
    const closeDialog = () => setDialog(null)

    const confirmReject = async (purchase: Purchase) => {
        try {
            await reject.mutateAsync(purchase.id)
            toast.success(`${purchase.code} was rejected and its goods taken out of stock`)
        } catch (e) {
            toast.error(toApiError(e).message)
        } finally {
            closeDialog()
        }
    }

    const s = summary.data
    const money = (n?: number | null) => (n === undefined || n === null ? '—' : formatNaira(n))
    const rejectTarget = dialog?.kind === 'reject' ? dialog.purchase : null

    return (
        <>
            <PageHeader
                title="Purchases"
                description="Cement, sand, granite and other materials bought from suppliers"
                actions={
                    <Button onClick={() => setDialog({ kind: 'new' })}>
                        <Plus className="size-4" aria-hidden /> Record purchase
                    </Button>
                }
            />

            <div className="mb-5 grid gap-3 sm:grid-cols-3">
                <KpiTile label="Waiting for approval" value={s ? s.pending.toLocaleString('en-NG') : '—'} note="Goods received, not yet priced" />
                {canManage && (
                    <>
                        <KpiTile label="Bought this month" value={money(s?.boughtThisMonth)} note="Approved purchases" />
                        <KpiTile label="Owed to suppliers" value={money(s?.owedToSuppliers)} note="Across all suppliers" />
                    </>
                )}
            </div>

            <ListToolbar active={hasActiveFilters(params)} onClear={list.clearAll}>
                <SearchInput label="Search purchases" placeholder="Search number, supplier, reference or item" value={params.search} onChange={list.setSearch} />
                <FilterSelect
                    label="Filter by status"
                    allLabel="All purchases"
                    value={params.filters.status ?? ''}
                    options={[
                        { value: 'pending', label: 'Pending approval' },
                        { value: 'approved', label: 'Approved' },
                        { value: 'rejected', label: 'Rejected' },
                    ]}
                    onChange={(v) => list.setFilter('status', v)}
                />
                {canManage && (
                    <FilterSelect
                        label="Filter by payment"
                        allLabel="Any payment"
                        value={params.filters.payment ?? ''}
                        options={[
                            { value: 'paid', label: 'Paid' },
                            { value: 'partial', label: 'Partially paid' },
                            { value: 'unpaid', label: 'Unpaid' },
                        ]}
                        onChange={(v) => list.setFilter('payment', v)}
                    />
                )}
            </ListToolbar>

            <DataTable
                caption="Purchases"
                noun="purchases"
                columns={columns}
                rows={query.data?.items}
                total={query.data?.total ?? 0}
                params={params}
                getRowId={(purchase) => purchase.id}
                onPageChange={list.setPage}
                onPageSizeChange={list.setPageSize}
                onSortChange={list.setSort}
                onClearFilters={list.clearAll}
                isPending={query.isPending}
                isError={query.isError}
                isFetching={query.isFetching}
                onRetry={() => query.refetch()}
                empty={{
                    icon: ShoppingCart,
                    title: 'No purchases yet',
                    description: 'Record each delivery from a supplier. The goods go into stock, and management adds what they cost.',
                    action: <Button onClick={() => setDialog({ kind: 'new' })}>Record purchase</Button>,
                }}
                mobileCard={(purchase) => (
                    <div className="space-y-2.5">
                        <div className="flex items-start justify-between gap-3">
                            <PurchaseName purchase={purchase} />
                            {canManage && <TotalCell purchase={purchase} />}
                        </div>
                        <SupplierCell purchase={purchase} />
                        <ItemsCell purchase={purchase} />
                        <div className="flex flex-wrap items-start gap-3">
                            <StatusCell purchase={purchase} />
                            {canManage && <PaymentCell purchase={purchase} />}
                        </div>
                        <PurchaseActions purchase={purchase} canApprove={canManage} onView={onView} onApprove={onApprove} />
                    </div>
                )}
            />

            {dialog?.kind === 'new' && <PurchaseFormModal canPrice={canManage} onClose={closeDialog} />}
            {dialog?.kind === 'view' && (
                <PurchaseDetailsModal
                    purchase={dialog.purchase}
                    canManage={canManage}
                    onApprove={onApprove}
                    onReject={(purchase) => setDialog({ kind: 'reject', purchase })}
                    onPay={(purchase) => setDialog({ kind: 'pay', purchase })}
                    onClose={closeDialog}
                />
            )}
            {dialog?.kind === 'approve' && <ApprovePurchaseModal purchase={dialog.purchase} items={items.data ?? []} onClose={closeDialog} />}
            {dialog?.kind === 'pay' && <PayPurchaseModal purchase={dialog.purchase} onClose={closeDialog} />}

            <ConfirmDialog
                open={rejectTarget !== null}
                tone="danger"
                title="Reject this purchase?"
                confirmLabel="Reject purchase"
                loading={reject.isPending}
                onCancel={closeDialog}
                onConfirm={() => rejectTarget && confirmReject(rejectTarget)}
            >
                {rejectTarget && <p>{rejectTarget.code} from {rejectTarget.supplierName} will be rejected and its goods taken back out of stock. This only works if none of it has been used since. This cannot be undone.</p>}
            </ConfirmDialog>
        </>
    )
}