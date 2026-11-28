import { api } from '@/lib/api'
import { toApiQuery, type ListParams } from '@/lib/listParams'
import type { ApiSuccess, Paginated } from '@/types/api'
import type { DeliverableSale, Delivery, DeliveryInput, DeliveryStep, DeliverySummary, DeliveryUpdate } from './types'

export async function listDeliveries(params: ListParams): Promise<Paginated<Delivery>> {
    const response = await api.get<ApiSuccess<Paginated<Delivery>>>('/deliveries', { params: toApiQuery(params) })
    return response.data.data
}

export async function getDeliverySummary(): Promise<DeliverySummary> {
    const response = await api.get<ApiSuccess<DeliverySummary>>('/deliveries/summary')
    return response.data.data
}

/** Completed sales that have no delivery yet (or whose last delivery failed and was not rescheduled). */
export async function listDeliverableSales(): Promise<DeliverableSale[]> {
    const response = await api.get<ApiSuccess<DeliverableSale[]>>('/deliveries/sales')
    return response.data.data
}

export async function createDelivery(input: DeliveryInput): Promise<Delivery> {
    const response = await api.post<ApiSuccess<Delivery>>('/deliveries', input)
    return response.data.data
}

/** Pending, assigned or failed only. A failed delivery goes back to pending or assigned. */
export async function updateDelivery(id: string, input: DeliveryUpdate): Promise<Delivery> {
    const response = await api.patch<ApiSuccess<Delivery>>(`/deliveries/${id}`, input)
    return response.data.data
}

export async function moveDelivery(id: string, step: DeliveryStep): Promise<Delivery> {
    const response = await api.post<ApiSuccess<Delivery>>(`/deliveries/${id}/status`, step)
    return response.data.data
}