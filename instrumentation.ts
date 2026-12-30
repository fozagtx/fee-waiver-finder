// Runs once when the server starts
export async function register() {
  // Imported here, not at the top: Next also loads this file on the edge runtime, which has no SQLite
  if (process.env.NEXT_RUNTIME === 'nodejs') {
    const { startScheduler } = await import('./lib/waivers/scheduler');
    startScheduler();
  }
}
