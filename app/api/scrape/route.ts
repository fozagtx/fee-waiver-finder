import { NextRequest, NextResponse } from 'next/server';
import Firecrawl, { type ScrapeOptions } from '@mendable/firecrawl-js';

interface ScrapeRequestBody {
  url?: string;
  urls?: string[];
  [key: string]: unknown;
}

interface ApiError extends Error {
  status?: number;
}

export async function POST(request: NextRequest) {
  let apiKey = process.env.FIRECRAWL_API_KEY;
  
  if (!apiKey) {
    const headerApiKey = request.headers.get('X-Firecrawl-API-Key');
    
    if (!headerApiKey) {
      return NextResponse.json({ 
        success: false, 
        error: 'API configuration error. Please try again later or contact support.' 
      }, { status: 500 });
    }
    
    apiKey = headerApiKey;
  }

  try {
    const app = new Firecrawl({ apiKey });
    const body = await request.json() as ScrapeRequestBody;
    const { url, urls, ...params } = body;

    if (url && typeof url === 'string') {
      const data = await app.scrape(url, params as ScrapeOptions);
      return NextResponse.json({ success: true, data });
    } else if (urls && Array.isArray(urls)) {
      const job = await app.batchScrape(urls, { options: params as ScrapeOptions });
      return NextResponse.json({ success: job.status === 'completed', ...job });
    }

    return NextResponse.json({ success: false, error: 'Invalid request format. Please check your input and try again.' }, { status: 400 });

  } catch (error: unknown) {
    // Error in /api/scrape endpoint (SDK)
    const err = error as ApiError;
    const errorStatus = typeof err.status === 'number' ? err.status : 500;
    return NextResponse.json({ success: false, error: 'An error occurred while processing your request. Please try again later.' }, { status: errorStatus });
  }
} 