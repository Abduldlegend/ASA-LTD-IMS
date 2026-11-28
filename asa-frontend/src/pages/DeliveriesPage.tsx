import { Plus, Truck } from 'lucide-react'
import { useCallback, useState } from 'react'
import { toast } from 'sonner'
import { DataTable, FilterSelect, ListToolbar, SearchInput } from '@/components/data-table'
import { Button, KpiTile, PageHeader } from '@/components/ui'
import { DeliveryDetailsModal } from '@/features/deliveries/DeliveryDetailsModal'
import { DeliveryFormModal } from '@/features/deliveries/DeliveryFormModal'
import { CustomerCell, DeliveryActions, DeliveryName, DriverCell, ItemsCell, ScheduleCell, StatusCell } from '@/features/deliveries/DeliveryParts'
import { FailDeliveryModal } from '@/features/deliveries/FailDeliveryModal'
import { useDeliveryColumns } from '@/features/deliveries/deliveryColumns'
import type { Delivery } from '@/features/deliveries/types'
import { useDeliveryList, useDeliverySummary, useMoveDelivery } from '@/features/deliveries/useDeliveries'
import { useListParams } from '@/hooks/useListParams'
import { toApiError } from '@/lib/apiError'
import { hasActiveFilters, type ListSchema } from '@/lib/listParams'

const SCHEMA: ListSchema = {
    sortable: ['scheduledFor', 'code', 'customerName', 'status'],
    filters: { status: ['pending', 'assigned', 'in_transit', 'delivered', 'failed'] },
    defaultSort: { id: 'scheduledFor', desc: true },
}

type Dialog = { kind: 'new' } | { kind: 'view'; delivery: Delivery } | { kind: 'edit'; delivery: Delivery } | { kind: 'fail'; delivery: Delivery } | null

export function DeliveriesPage() {
    const list = useListParams(SCHEMA)
    const { params } = list
    const query = useDeliveryList(params)
    const summary = useDeliverySummary()
    const move = useMoveDelivery()
    const [dialog, setDialog] = useState<Dialog>(null)

    const onView = useCallback((delivery: Delivery) => setDialog({ kind: 'view', delivery }), [])
    const columns = useDeliveryColumns({ onView })
    const closeDialog = () => setDialog(null)

    const step = async (delivery: Delivery, status: 'in_transit' | 'delivered', message: string) => {
        try {
            const done = await move.mutateAsync({ id: delivery.id, step: { status } })
            toast.success(`${done.code} ${message}`)
            closeDialog()
        } catch (e) {
            toast.error(toApiError(e).message)
        }
    }

    const s = summary.data
    const count = (n?: number) => (n === undefined ? '—' : n.toLocaleString('en-NG'))

    return (
        <>
            <PageHeader
                title="Deliveries"
                description="Goods sent out to customers, with the driver, the vehicle and where each one has got to"
                actions={
                    <Button onClick={() => setDialog({ kind: 'new' })}>
                        <Plus className="size-4" aria-hidden /> Arrange delivery
                    </Button>
                }
            />

            <div className="mb-5 grid grid-cols-2 gap-3 lg:grid-cols-4">
                <KpiTile label="Needs a driver" value={count(s?.needsDriver)} note="Not yet assigned" />
                <KpiTile label="Ready to go" value={count(s?.readyToGo)} note={s && s.overdue > 0 ? `${s.overdue} late` : 'Driver and vehicle chosen'} />
                <KpiTile label="On the road" value={count(s?.onTheRoad)} note="In transit now" />
                <KpiTile label="Delivered today" value={count(s?.deliveredToday)} note="Arrived safely" />
            </div>

            <ListToolbar active={hasActiveFilters(params)} onClear={list.clearAll}>
                <SearchInput label="Search deliveries" placeholder="Search number, customer, address or driver" value={params.search} onChange={list.setSearch} />
                <FilterSelect
                    label="Filter by status"
                    allLabel="All deliveries"
                    value={params.filters.status ?? ''}
                    options={[
                        { value: 'pending', label: 'Pending' },
                        { value: 'assigned', label: 'Assigned' },
                        { value: 'in_transit', label: 'In transit' },
                        { value: 'delivered', label: 'Delivered' },
                        { value: 'failed', label: 'Failed' },
                    ]}
                    onChange={(v) => list.setFilter('status', v)}
                />
            </ListToolbar>

            <DataTable
                caption="Deliveries"
                noun="deliveries"
                columns={columns}
                rows={query.data?.items}
                total={query.data?.total ?? 0}
                params={params}
                getRowId={(delivery) => delivery.id}
                onPageChange={list.setPage}
                onPageSizeChange={list.setPageSize}
                onSortChange={list.setSort}
                onClearFilters={list.clearAll}
                isPending={query.isPending}
                isError={query.isError}
                isFetching={query.isFetching}
                onRetry={() => query.refetch()}
                empty={{
                    icon: Truck,
                    title: 'No deliveries yet',
                    description: 'Arrange a delivery for a sale that has to be taken to the customer.',
                    action: <Button onClick={() => setDialog({ kind: 'new' })}>Arrange delivery</Button>,
                }}
                mobileCard={(delivery) => (
                    <div className="space-y-2.5">
                        <div className="flex items-start justify-between gap-3">
                            <DeliveryName delivery={delivery} />
                            <ScheduleCell delivery={delivery} />
                        </div>
                        <CustomerCell delivery={delivery} />
                        <ItemsCell delivery={delivery} />
                        <div className="flex flex-wrap items-start justify-between gap-3">
                            <StatusCell delivery={delivery} />
                            <DriverCell delivery={delivery} />
                        </div>
                        <DeliveryActions delivery={delivery} onView={onView} />
                    </div>
                )}
            />

            {dialog?.kind === 'new' && <DeliveryFormModal onClose={closeDialog} />}
            {dialog?.kind === 'edit' && <DeliveryFormModal delivery={dialog.delivery} onClose={closeDialog} />}
            {dialog?.kind === 'fail' && <FailDeliveryModal delivery={dialog.delivery} onClose={closeDialog} />}
            {dialog?.kind === 'view' && (
                <DeliveryDetailsModal
                    delivery={dialog.delivery}
                    busy={move.isPending}
                    onEdit={(delivery) => setDialog({ kind: 'edit', delivery })}
                    onStart={(delivery) => step(delivery, 'in_transit', 'is on the road')}
                    onDelivered={(delivery) => step(delivery, 'delivered', 'marked as delivered')}
                    onFail={(delivery) => setDialog({ kind: 'fail', delivery })}
                    onClose={closeDialog}
                />
            )}
        </>
    )
}