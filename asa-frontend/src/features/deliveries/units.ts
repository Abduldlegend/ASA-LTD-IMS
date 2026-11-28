import { todayISO } from '@/features/production/units'
import { describeLine } from '@/features/sales/units'
import type { Delivery, DeliveryLine } from './types'

/** "120 m² Double T interlock". */
export const lineText = (line: DeliveryLine) => describeLine(line)

/** Not yet on the road and the day planned has passed. Dates are YYYY-MM-DD, so they compare as text. */
export const isLate = (delivery: Pick<Delivery, 'status' | 'scheduledFor'>, today = todayISO()) =>
    (delivery.status === 'pending' || delivery.status === 'assigned') && delivery.scheduledFor < today

/** Editing is allowed until the goods arrive. Editing a failed delivery reschedules it. */
export const canEdit = (delivery: Pick<Delivery, 'status'>) => delivery.status !== 'delivered' && delivery.status !== 'in_transit'