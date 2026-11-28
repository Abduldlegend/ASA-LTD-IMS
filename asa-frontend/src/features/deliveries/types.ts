import type { SaleUnit } from '@/features/sales/types'

/**
 * Pending: no driver yet. Assigned: driver and vehicle chosen. In transit: on the road.
 * Delivered and failed end a trip; a failed delivery can be rescheduled, which reopens it.
 */
export type DeliveryStatus = 'pending' | 'assigned' | 'in_transit' | 'delivered' | 'failed'

export interface DeliveryLine {
    productName: string
    unit: SaleUnit
    quantity: number
}

export interface DeliveryEvent {
    status: DeliveryStatus
    /** ISO date and time. */
    at: string
    by: string
}

export interface Delivery {
    id: string
    /** Made by the server, for example "DEL-0004". */
    code: string
    saleId: string
    saleCode: string
    customerName: string
    /** Who to call on arrival. */
    phone: string
    address: string
    lines: DeliveryLine[]
    /** YYYY-MM-DD */
    scheduledFor: string
    driverName: string
    vehicle: string
    status: DeliveryStatus
    note: string
    /** Why the last attempt failed. Empty otherwise. */
    failureReason: string
    recordedBy: string
    /** YYYY-MM-DD, once delivered. */
    deliveredOn: string | null
    createdAt: string
    history: DeliveryEvent[]
}

/** A sale that can still be sent out: completed, and with no delivery open or done. */
export interface DeliverableSale {
    id: string
    code: string
    customerName: string
    phone: string
    address: string
    soldOn: string
    lines: DeliveryLine[]
}

export interface DeliveryInput {
    saleId: string
    scheduledFor: string
    address: string
    phone: string
    /** Driver and vehicle go together: give both, or neither. */
    driverName: string
    vehicle: string
    note: string
}

export type DeliveryUpdate = Omit<DeliveryInput, 'saleId'>

export type DeliveryStep = { status: 'in_transit' | 'delivered' } | { status: 'failed'; reason: string }

export interface DeliverySummary {
    needsDriver: number
    readyToGo: number
    onTheRoad: number
    deliveredToday: number
    overdue: number
}