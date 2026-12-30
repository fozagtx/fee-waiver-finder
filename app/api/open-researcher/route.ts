import { NextRequest, NextResponse } from 'next/server'
import { findOrCreateSearch } from '@/lib/waivers/db'
import { readLiveSearch, startLiveSearch } from '@/lib/waivers/live'

// Starts a search and returns its id; GET returns its progress
export async function POST(req: NextRequest) {
  const { query } = await req.json()

  if (typeof query !== 'string' || !query.trim()) {
    return NextResponse.json({ error: 'Query is required' }, { status: 400 })
  }

  if (!process.env.OPENSERV_API_KEY) {
    return NextResponse.json(
      { error: 'OPENSERV_API_KEY is not configured. Please add it to your environment variables.' },
      { status: 500 }
    )
  }

  // Get Firecrawl API key from headers first, then fall back to environment variables
  const firecrawlApiKey = req.headers.get('X-Firecrawl-API-Key') || process.env.FIRECRAWL_API_KEY

  if (!firecrawlApiKey) {
    return NextResponse.json(
      { error: 'FIRECRAWL_API_KEY is not configured. Please add it via the interface.' },
      { status: 500 }
    )
  }

  // Set Firecrawl API key as environment variable for the agent to use
  process.env.FIRECRAWL_API_KEY = firecrawlApiKey

  const searchId = findOrCreateSearch(query.trim())
  startLiveSearch(searchId)
  return NextResponse.json({ searchId })
}

export function GET(req: NextRequest) {
  const searchId = Number(req.nextUrl.searchParams.get('searchId'))
  const after = Number(req.nextUrl.searchParams.get('after') ?? 0)
  const messages = readLiveSearch(searchId, after)
    ?? [{ type: 'error', error: 'The search stopped because the app restarted. Anything found so far is saved below.' }]
  return NextResponse.json({ messages })
}
