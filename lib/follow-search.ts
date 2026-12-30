const POLL_MS = 1500
const MAX_FAILURES = 5

// Yields a running search's messages until it finishes. Uses short requests rather than one long stream,
// because tunnels and proxies often hold a streamed response back until it is complete.
export async function* followSearch(searchId: number) {
  let after = 0
  let failures = 0

  while (true) {
    let messages
    try {
      const response = await fetch(`/api/open-researcher?searchId=${searchId}&after=${after}`, { cache: 'no-store' })
      if (!response.ok) throw new Error(`The server answered ${response.status}`)
      messages = (await response.json()).messages
      failures = 0
    } catch (error) {
      if (++failures === MAX_FAILURES) throw error
      messages = []
    }

    after += messages.length
    for (const message of messages) {
      yield message
      if (message.type === 'done' || message.type === 'error') return
    }
    await new Promise(resolve => setTimeout(resolve, POLL_MS))
  }
}
