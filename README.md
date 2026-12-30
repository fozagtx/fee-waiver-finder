<h1 align="center">Fee Waiver Finder</h1>

<p align="center">
  <img src="https://media1.giphy.com/media/v1.Y2lkPTc5MGI3NjExaGJncnpmamlzc3RnMzNpeXNwcGk1Z3kwemd6c2w1ZDdxcGZwdWJwdiZlcD12MV9pbnRlcm5hbF9naWZfYnlfaWQmY3Q9Zw/hhNLykzY76wu7oGFU0/giphy.gif" alt="Open Researcher Demo" width="100%">
</p>

Finds application fee waivers for undergraduate and graduate programmes, saves their deadlines and requirements, and alerts you before they close. Built on [Open Researcher](https://github.com/mendableai/open-researcher); the recording above shows the original project.

## Features

- **Search by chat**: Describe what you are applying for and watch the agent search and read university pages
- **Checked against the source**: A waiver is saved only if its quotes and dates are on the page that was read
- **Deadlines**: Saved waivers are listed soonest first, with eligibility, steps, key dates and the source link
- **Daily checks**: Searches that found something are repeated every 24 hours, and can be paused or deleted
- **Alerts**: New waivers, changed deadlines, and reminders 14, 7, 3 and 1 days before a deadline and on the day, in the app and as browser notifications

Daily checks and alerts run inside the server, so they need the app to be running.

## Prerequisites

- Node.js 22.13+ and npm
- API Keys (at least one required):
  - `OPENSERV_API_KEY` - For AI functionality
  - `FIRECRAWL_API_KEY` - For web scraping (can be added via UI)

## Quick Start

1. **Clone the repository**
   ```bash
   git clone https://github.com/fozagtx/fee-waiver-finder
   cd fee-waiver-finder
   ```

2. **Install dependencies**
   ```bash
   npm install
   ```

3. **Set up environment variables**
   ```bash
   cp .env.local.example .env.local
   ```
   
   Edit `.env.local` and add your API keys:
   ```
   OPENSERV_API_KEY=your_openserv_api_key
   FIRECRAWL_API_KEY=your_firecrawl_api_key  # Can be added via UI, but daily checks need it here
   ```

4. **Run the development server**
   ```bash
   npm run dev
   ```

5. **Open your browser**
   Navigate to [http://localhost:3000](http://localhost:3000)

## Environment Variables

| Variable | Required | Description |
|----------|----------|-------------|
| `OPENSERV_API_KEY` | Yes | OpenServ API key for AI functionality |
| `FIRECRAWL_API_KEY` | No* | Firecrawl API key for web scraping |
| `WAIVER_DB_PATH` | No | Database file, `data/waivers.db` by default |

*Can be provided through the UI if not set in environment variables

## Getting API Keys

- **OpenServ API Key**: Visit [OpenServ Console](https://console.openserv.ai/)
- **Firecrawl API Key**: Visit [Firecrawl](https://www.firecrawl.dev/)

## Usage

1. Describe what you are applying for: subject, level, country and intake
2. Open a saved waiver to see who qualifies, how to get it and the quoted source
3. Mark waivers as applied or hidden to stop their reminders
4. Open **Alerts** and turn on browser notifications

Always confirm a deadline on the official page before you rely on it.

## Remote access

The app has no login: anyone with the address can run searches on your API credits and change your data.

```bash
npm run build
npm start -- -H 127.0.0.1
npx outray@latest 3000
```

Without an OutRay login the tunnel closes after 60 minutes. Run `npx outray@latest login` first to keep it open.

## Project Structure

```
fee-waiver-finder/
├── app/
│   ├── api/              # API routes
│   ├── open-researcher/  # Main application page
│   └── layout.tsx        # Root layout
├── components/           # React components
│   ├── ui/              # UI components
│   └── thinking-chat.tsx # Main chat interface
├── lib/                 # OpenServ client, Firecrawl functions, utilities
├── mastra/              # Mastra agents and tools
└── public/              # Static assets
```

## Development

```bash
# Run development server
npm run dev

# Build for production
npm run build

# Start production server
npm start

# Run linting
npm run lint

# Open Mastra Studio to run and inspect the agents
npm run mastra:dev
```

## Tech Stack

- **Next.js 15** - React framework
- **TypeScript** - Type safety
- **Tailwind CSS** - Styling
- **Mastra** - Agent framework
- **OpenServ (SERV Reasoning)** - AI inference
- **Firecrawl** - Web scraping
- **Radix UI** - UI components

## Contributing

1. Fork the repository
2. Create your feature branch (`git checkout -b feature/amazing-feature`)
3. Commit your changes (`git commit -m 'Add some amazing feature'`)
4. Push to the branch (`git push origin feature/amazing-feature`)
5. Open a Pull Request

## License

MIT, the same licence as [Open Researcher](https://github.com/mendableai/open-researcher), which this project is based on.

## Acknowledgments

- Built with [Firecrawl](https://www.firecrawl.dev/) for powerful web scraping
- Powered by [OpenServ](https://www.openserv.ai/) for AI capabilities
- UI components from [Radix UI](https://www.radix-ui.com/) and [shadcn/ui](https://ui.shadcn.com/)