'use client'

import { useEffect, useState, useTransition } from 'react'
import { Bell } from 'lucide-react'
import type { PushSubscription as PushSubscriptionData } from 'web-push'
import { disablePush, enablePush, readAlerts } from '@/app/actions'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog'
import type { Alert } from '@/lib/waivers/types'
import { cn } from '@/lib/utils'

type PushState = 'loading' | 'unsupported' | 'off' | 'on'

function usePush(pushKey: string) {
  const [state, setState] = useState<PushState>('loading')
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (!('serviceWorker' in navigator) || !('PushManager' in window)) {
      setState('unsupported')
      return
    }
    navigator.serviceWorker.register('/sw.js')
      .then((registration) => registration.pushManager.getSubscription())
      .then((subscription) => setState(subscription ? 'on' : 'off'))
      .catch(() => setState('unsupported'))
  }, [])

  async function toggle() {
    setError(null)
    try {
      const { pushManager } = await navigator.serviceWorker.ready
      const existing = await pushManager.getSubscription()
      if (existing) {
        await existing.unsubscribe()
        await disablePush(existing.endpoint)
        setState('off')
        return
      }
      if (await Notification.requestPermission() !== 'granted') {
        setError('Notifications are blocked. Allow them for this site in your browser settings.')
        return
      }
      const subscription = await pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: pushKey })
      await enablePush(subscription.toJSON() as PushSubscriptionData)
      setState('on')
    } catch (cause) {
      setError(`Browser notifications could not be changed: ${cause instanceof Error ? cause.message : cause}`)
    }
  }

  return { state, error, toggle }
}

export function AlertsDialog({ alerts, unread, pushKey }: { alerts: Alert[]; unread: number; pushKey: string }) {
  const [pending, startTransition] = useTransition()
  const push = usePush(pushKey)

  return (
    <Dialog>
      <DialogTrigger asChild>
        <Button variant="code" className="gap-2">
          <Bell className="h-4 w-4" />
          {unread > 0 ? `Alerts (${unread} new)` : 'Alerts'}
        </Button>
      </DialogTrigger>
      <DialogContent className="sm:max-w-md bg-white dark:bg-zinc-900 text-gray-700 dark:text-gray-300">
        <DialogHeader>
          <DialogTitle className="text-gray-900 dark:text-white">Alerts</DialogTitle>
          <DialogDescription className="text-gray-600 dark:text-gray-400">
            New waivers, changed deadlines, and reminders 14, 7, 3 and 1 days before a deadline and on the day.
          </DialogDescription>
        </DialogHeader>
        <div className="flex flex-wrap gap-2">
          {push.state !== 'unsupported' && (
            <Button variant="orange" disabled={pending || push.state === 'loading'} onClick={() => startTransition(push.toggle)}>
              {push.state === 'on' ? 'Turn off browser notifications' : 'Turn on browser notifications'}
            </Button>
          )}
          {unread > 0 && (
            <Button variant="code" disabled={pending} onClick={() => startTransition(readAlerts)}>Mark all as read</Button>
          )}
        </div>
        {push.state === 'unsupported' && <p className="text-sm">This browser does not support notifications. Alerts still appear here.</p>}
        {push.error && <p className="text-sm text-red-700 dark:text-red-400" role="alert">{push.error}</p>}
        <div className="max-h-[50vh] overflow-y-auto space-y-2" tabIndex={0} aria-label="Alert list">
          {alerts.length === 0 && <p className="text-sm">No alerts yet.</p>}
          {alerts.map((alert) => (
            <div key={alert.id} className="p-3 rounded-lg bg-gray-50 dark:bg-gray-800 text-sm break-words">
              <p className={cn(!alert.read && 'font-medium text-gray-900 dark:text-white')}>{alert.message}</p>
              <p className="text-gray-600 dark:text-gray-400">
                {new Date(alert.createdAt).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}
              </p>
            </div>
          ))}
        </div>
      </DialogContent>
    </Dialog>
  )
}
