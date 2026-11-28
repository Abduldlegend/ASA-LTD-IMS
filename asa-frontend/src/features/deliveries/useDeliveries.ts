import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import type { ListParams } from '@/lib/listParams'
import { createDelivery, getDeliverySummary, listDeliverableSales, listDeliveries, moveDelivery, updateDelivery } from './deliveries.api'
import type { DeliveryInput, DeliveryStep, DeliveryUpdate } from './types'

export const deliveryKeys = {
    all: ['deliveries'] as const,
    list: (params: ListParams) => ['deliveries', 'list', params] as const,
    summary: ['deliveries', 'summary'] as const,
    sales: ['deliveries', 'sales'] as const,
}

export function useDeliveryList(params: ListParams) {
    return useQuery({ queryKey: deliveryKeys.list(params), queryFn: () => listDeliveries(params), placeholderData: keepPreviousData })
}

export function useDeliverySummary() {
    return useQuery({ queryKey: deliveryKeys.summary, queryFn: getDeliverySummary })
}

export function useDeliverableSales(enabled: boolean) {
    return useQuery({ queryKey: deliveryKeys.sales, queryFn: listDeliverableSales, enabled })
}

function useRefresh() {
    const queryClient = useQueryClient()
    return () => queryClient.invalidateQueries({ queryKey: deliveryKeys.all })
}

export function useCreateDelivery() {
    const refresh = useRefresh()
    return useMutation({ mutationFn: (input: DeliveryInput) => createDelivery(input), onSuccess: refresh })
}

export function useUpdateDelivery() {
    const refresh = useRefresh()
    return useMutation({ mutationFn: ({ id, input }: { id: string; input: DeliveryUpdate }) => updateDelivery(id, input), onSuccess: refresh })
}

export function useMoveDelivery() {
    const refresh = useRefresh()
    return useMutation({ mutationFn: ({ id, step }: { id: string; step: DeliveryStep }) => moveDelivery(id, step), onSuccess: refresh })
}