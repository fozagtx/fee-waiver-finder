import { Metadata } from 'next'
import OpenResearcherContent from './open-researcher/open-researcher-content'
import { daysBetween, localToday } from '@/lib/waivers/dates'
import { countUnreadAlerts, listAlerts, listSearches, listWaivers } from '@/lib/waivers/db'
import { pushPublicKey } from '@/lib/waivers/push'

export const metadata: Metadata = {
  title: 'Fee Waiver Finder',
  description: 'Finds university application fee waivers with their deadlines, and alerts you before they close',
}

export const dynamic = 'force-dynamic'

export default function Home() {
  const today = localToday()
  return (
    <OpenResearcherContent
      waivers={listWaivers().map((waiver) => ({
        ...waiver,
        daysLeft: waiver.deadline ? daysBetween(today, waiver.deadline) : null,
      }))}
      searches={listSearches()}
      alerts={listAlerts()}
      unread={countUnreadAlerts()}
      pushKey={pushPublicKey()}
    />
  )
}
