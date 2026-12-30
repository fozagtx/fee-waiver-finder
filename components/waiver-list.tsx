'use client'

import { useState, useTransition } from 'react'
import { ChevronDown, Loader2 } from 'lucide-react'
import { changeWaiverStatus, checkSearchNow, removeSearch, toggleSearch } from '@/app/actions'
import { describeDaysLeft, formatDate } from '@/lib/waivers/dates'
import type { Search, Waiver, WaiverStatus } from '@/lib/waivers/types'
import { cn } from '@/lib/utils'

export interface DatedWaiver extends Waiver {
  daysLeft: number | null
}

const LEVEL_NAMES = { undergraduate: 'Undergraduate', graduate: 'Graduate', both: 'Undergraduate and graduate' }

const GROUPS: { title: string; includes: (daysLeft: number | null) => boolean }[] = [
  { title: 'Due within 14 days', includes: (days) => days !== null && days >= 0 && days <= 14 },
  { title: 'Later', includes: (days) => days !== null && days > 14 },
  { title: 'No deadline published', includes: (days) => days === null },
  { title: 'Closed for this round', includes: (days) => days !== null && days < 0 },
]

const SMALL_BUTTON = 'min-h-9 px-3 rounded-lg text-sm font-medium bg-white hover:bg-gray-100 dark:bg-gray-900 dark:hover:bg-gray-700 border border-gray-200 dark:border-gray-700 text-gray-700 dark:text-gray-300 transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-500'
const SELECT = 'min-h-9 px-3 rounded-lg text-sm bg-white dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 text-zinc-900 dark:text-zinc-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-500'

export function WaiverList({ waivers, searches }: { waivers: DatedWaiver[]; searches: Search[] }) {
  const [level, setLevel] = useState('all')
  const [status, setStatus] = useState('tracked')

  if (waivers.length === 0 && searches.length === 0) return null

  const shown = waivers.filter((w) => w.status === status && (level === 'all' || w.level === 'both' || w.level === level))

  // Headings have no dark variant: the page behind them stays white, only the cards turn dark
  return (
    <div className="space-y-8 text-gray-700 dark:text-gray-300">
      {waivers.length > 0 && (
        <section className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-xl font-semibold text-[#36322F]">Your fee waivers</h2>
            <div className="flex gap-2">
              <select aria-label="Level" className={SELECT} value={level} onChange={(e) => setLevel(e.target.value)}>
                <option value="all">All levels</option>
                <option value="undergraduate">Undergraduate</option>
                <option value="graduate">Graduate</option>
              </select>
              <select aria-label="Show" className={SELECT} value={status} onChange={(e) => setStatus(e.target.value)}>
                <option value="tracked">To apply</option>
                <option value="applied">Applied</option>
                <option value="hidden">Hidden</option>
              </select>
            </div>
          </div>

          {shown.length === 0 && <p className="text-sm text-gray-600">No waivers match these filters.</p>}
          {GROUPS.map(({ title, includes }) => {
            const group = shown.filter((waiver) => includes(waiver.daysLeft))
            return group.length > 0 && (
              <div key={title} className="space-y-2">
                <h3 className="text-sm font-medium text-gray-600">{title}</h3>
                {group.map((waiver) => <WaiverCard key={waiver.id} waiver={waiver} />)}
              </div>
            )
          })}
        </section>
      )}

      {searches.length > 0 && (
        <section className="space-y-2">
          <h2 className="text-xl font-semibold text-[#36322F]">Daily checks</h2>
          {searches.map((search) => <SearchRow key={search.id} search={search} />)}
        </section>
      )}
    </div>
  )
}

function WaiverCard({ waiver }: { waiver: DatedWaiver }) {
  const [pending, startTransition] = useTransition()
  const { deadline, daysLeft } = waiver
  const soon = daysLeft !== null && daysLeft >= 0 && daysLeft <= 14

  const details = [
    ['Who qualifies', waiver.eligibility],
    ['How to get it', waiver.howToApply],
    ...waiver.keyDates.map(({ label, date }) => [label, formatDate(date)]),
    ['Level', LEVEL_NAMES[waiver.level]],
    ...(waiver.fee ? [['Normal fee', waiver.fee]] : []),
  ]
  const actions = ([['tracked', 'Move back to apply'], ['applied', 'Mark as applied'], ['hidden', 'Hide']] as [WaiverStatus, string][])
    .filter(([status]) => status !== waiver.status)

  return (
    <details className="group rounded-lg bg-gray-50 dark:bg-gray-800 text-sm">
      <summary className="flex items-start justify-between gap-4 p-3 lg:p-4 rounded-lg cursor-pointer list-none [&::-webkit-details-marker]:hidden hover:bg-gray-100 dark:hover:bg-gray-700 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-500">
        <span className="min-w-0">
          <span className="block text-base font-medium text-gray-900 dark:text-white">{waiver.institution}</span>
          <span className="block">{waiver.program}, {waiver.country}</span>
        </span>
        <span className="flex items-start gap-2 flex-shrink-0 text-right">
          <span>
            <span className="block font-medium text-gray-900 dark:text-white">{deadline ? formatDate(deadline) : 'No date'}</span>
            {daysLeft !== null && (
              <span className={cn('block', soon && 'font-medium text-orange-700 dark:text-orange-400')}>
                {daysLeft < 0 ? 'Closed' : `Due ${describeDaysLeft(daysLeft)}`}
              </span>
            )}
          </span>
          <ChevronDown className="h-4 w-4 mt-0.5 transition-transform group-open:rotate-180" />
        </span>
      </summary>
      <div className="px-3 lg:px-4 pb-4 space-y-3">
        {deadline && <p>{waiver.deadlineType === 'waiver' ? 'This is the last day to request the waiver.' : 'This is the application deadline.'}</p>}
        <dl className="space-y-2">
          {details.map(([term, description]) => (
            <div key={term + description}>
              <dt className="font-medium text-gray-900 dark:text-white">{term}</dt>
              <dd className="whitespace-pre-line">{description}</dd>
            </div>
          ))}
        </dl>
        <blockquote className="italic space-y-1">
          <p>“{waiver.waiverQuote}”</p>
          {waiver.deadlineQuote && <p>“{waiver.deadlineQuote}”</p>}
        </blockquote>
        <p>
          Quoted from{' '}
          <a href={waiver.sourceUrl} target="_blank" rel="noopener noreferrer" className="text-orange-700 dark:text-orange-400 underline underline-offset-2 break-all">
            {new URL(waiver.sourceUrl).host}
          </a>
          {waiver.deadlineUrl && (
            <>
              {' '}and its{' '}
              <a href={waiver.deadlineUrl} target="_blank" rel="noopener noreferrer" className="text-orange-700 dark:text-orange-400 underline underline-offset-2">
                deadlines page
              </a>
            </>
          )}, checked {formatDate(waiver.lastChecked.slice(0, 10))}. Confirm on the official page before you apply.
        </p>
        <div className="flex flex-wrap gap-2">
          {actions.map(([status, label]) => (
            <button key={status} className={SMALL_BUTTON} disabled={pending} onClick={() => startTransition(() => changeWaiverStatus(waiver.id, status))}>
              {label}
            </button>
          ))}
        </div>
      </div>
    </details>
  )
}

function SearchRow({ search }: { search: Search }) {
  const [pending, startTransition] = useTransition()
  const running = search.status === 'running'

  return (
    <div className="flex flex-wrap items-center justify-between gap-3 p-3 lg:p-4 rounded-lg bg-gray-50 dark:bg-gray-800 text-sm">
      <div className="min-w-0 flex-1 basis-64">
        <p className="font-medium text-gray-900 dark:text-white break-words">{search.query}</p>
        <p className="flex items-center gap-2">
          {running && <Loader2 className="h-3 w-3 animate-spin text-orange-500" />}
          {running
            ? 'Checking now'
            : `${search.active ? 'Checked every day' : 'Paused'}${search.lastRunAt ? `, last on ${new Date(search.lastRunAt).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}` : ''}`}
        </p>
        {search.error && <p className="text-red-700 dark:text-red-400 break-words">{search.error}</p>}
      </div>
      <div className="flex gap-2">
        <button className={SMALL_BUTTON} disabled={pending || running} onClick={() => startTransition(() => checkSearchNow(search.id))}>Check now</button>
        <button className={SMALL_BUTTON} disabled={pending} onClick={() => startTransition(() => toggleSearch(search.id, !search.active))}>
          {search.active ? 'Pause' : 'Resume'}
        </button>
        <button className={SMALL_BUTTON} disabled={pending || running} onClick={() => startTransition(() => removeSearch(search.id))}>Delete</button>
      </div>
    </div>
  )
}
