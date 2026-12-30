'use server'

import { revalidatePath } from 'next/cache'
import type { PushSubscription } from 'web-push'
import { z } from 'zod'
import {
  deletePushSubscription, deleteSearch, markAlertsRead, savePushSubscription, setSearchActive, setWaiverStatus,
} from '@/lib/waivers/db'
import { runScan } from '@/lib/waivers/scan'
import { WAIVER_STATUSES } from '@/lib/waivers/types'

const id = z.number().int().positive()

export async function checkSearchNow(searchId: number): Promise<void> {
  // Takes minutes; the page refreshes itself. A failure is stored on the search and shown there.
  runScan(id.parse(searchId), { automatic: true }).catch((error) => console.error('Check failed:', error))
  revalidatePath('/')
}

export async function toggleSearch(searchId: number, active: boolean): Promise<void> {
  setSearchActive(id.parse(searchId), z.boolean().parse(active))
  revalidatePath('/')
}

export async function removeSearch(searchId: number): Promise<void> {
  deleteSearch(id.parse(searchId))
  revalidatePath('/')
}

export async function changeWaiverStatus(waiverId: number, status: string): Promise<void> {
  setWaiverStatus(id.parse(waiverId), z.enum(WAIVER_STATUSES).parse(status))
  revalidatePath('/')
}

export async function readAlerts(): Promise<void> {
  markAlertsRead()
  revalidatePath('/')
}

const pushSubscription = z.object({
  endpoint: z.url({ protocol: /^https$/ }),
  keys: z.object({ p256dh: z.string(), auth: z.string() }),
})

export async function enablePush(subscription: PushSubscription): Promise<void> {
  savePushSubscription(pushSubscription.parse(subscription))
}

export async function disablePush(endpoint: string): Promise<void> {
  deletePushSubscription(z.string().parse(endpoint))
}
