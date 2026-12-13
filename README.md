![Pat's PreTrips — Pre-trips done in minutes, not paperwork.](public/banner.png)

# Pat's PreTrips 2.0
 
Pat's PreTrips is a web application designed to help truck drivers manage and document their pre-trip inspections. This app allows drivers to record inspection details, track defects, and maintain a history of their pre-trip inspections.
 
## Features
 
- **User Authentication**: Secure login via Google or Email
- **Pre-Trip Management**: Create, view, and manage pre-trip inspection records
- **Defect Tracking**: Document and track vehicle defects
- **Responsive Design**: Works on desktop and mobile devices
- **Installable PWA**: Add to your home screen for a full-screen, app-like experience with an offline fallback page
- **Email pre-trips (paid)**: send each pre-trip as a PDF to dispatch or yourself when it's completed, or from any trip at any time, through Amazon SES. Locked behind the Clerk Billing feature `email_pretrips`. See [docs/email.md](docs/email.md).
- **AI connector**: an [MCP](https://modelcontextprotocol.io) server at `https://patspretrips.ca/api/mcp` that Claude, Muse, Gemini or any MCP-capable assistant can connect to. Send it a photo of the odometer and the licence plate, tell it the make and model, and it starts your pre-trip once you confirm it; it can also update a trip from the last 24 hours. See [docs/mcp-ai-guide.md](docs/mcp-ai-guide.md) for setup (Clerk sign-in, the database migrations) and the rules the assistant follows.
- **Organizations**: drivers work in their personal space or in a [Clerk organization](https://clerk.com/docs/organizations/overview) picked in the header. An organization shares its vehicles, carriers and email settings with every member; only its admins change them, and its own plan unlocks emailing pre-trips. Solo users work exactly as before. See [docs/organizations.md](docs/organizations.md).
- **Defect photos**: take pictures of defects on the pre-trip form or the trip's page. They're kept in a private Vercel Blob store, shown only to the driver who took them, and can go in the emailed PDF, the email, both or neither. See [docs/defect-photos.md](docs/defect-photos.md).
- **Audit trail**: every change to trips, signatures, repairs and email settings, and every email sent, from the web app or an AI app, is recorded in `pt_audit_events` (best-effort; no page for it yet). See [docs/audit-trail.md](docs/audit-trail.md) for what is recorded, the migration and example queries.
 
## Technology Stack
 
- **Frontend**:
  - [Next.js 16](https://nextjs.org/) with [App Router](https://nextjs.org/docs/app)
  - [React 19.2](https://react.dev/)
  - [TailwindCSS 4](https://tailwindcss.com/)
  - [TanStack Query](https://tanstack.com/query/latest) for data fetching
  - [TypeScript](https://www.typescriptlang.org/)
 
- **Backend**:
  - [Next.js API Routes](https://nextjs.org/docs/api-routes/introduction)
  - [Clerk](https://clerk.com/) for authentication
  - [Neon Database](https://neon.tech/) (PostgreSQL)
  - [Zod](https://zod.dev/) for validation
 
- **Tooling**:
  - [Biome](https://biomejs.dev/) for formatting and linting (including Tailwind class sorting), auto-fixed on every PR
 
## Getting Started
 
### Prerequisites
 
- Node.js 18.x or later
- npm or yarn or bun
- PostgreSQL database (or Neon account)
 
### Installation
 
1. Clone the repository
   ```bash
   git clone https://github.com/pmacdon15/pats-pretrips-2.0.git
   cd pats-pretrips-2.0
   ```
 
2. Install dependencies
   ```bash
   npm install
   # or
   yarn install
   ```
 
3. Set up environment variables
   Create a `.env.local` file with the following variables:
   ```
    DATABASE_URL=

    

    REVERSE_GEOCODING_API_KEY=
   ```
   `.env.sample` lists every variable. `REVERSE_GEOCODING_API_KEY` is a Google
   Geocoding API key, used to prefill the inspection address; see
   [docs/geocoding.md](docs/geocoding.md) for how to restrict it and cap its
   cost in Google Cloud.
 
4. Set up the database
   Run `src/lib/sql/makeDb.sql` (the trips table), then every dated file in
   `src/lib/sql/` in date order, oldest first. All of them are safe to run again.
   `2026-12-13-defect-photos.sql` adds defect photos
   ([docs/defect-photos.md](docs/defect-photos.md)). `2026-11-22-organizations.sql` adds the tables an
   organization's space uses ([docs/organizations.md](docs/organizations.md));
   until it's run, solo users are unaffected and organizations have no
   shared vehicles, carriers or email settings.
 
5. Start the development server
   ```bash
   npm run dev
   # or
   bun dev
   ```
 
6. Open [http://localhost:3000](http://localhost:3000) in your browser to see the application.
 
## Database Schema
 
The application uses a Neon PostgreSQL database with the following main table:
 
- **PTTrips**: Stores pre-trip inspection data including driver information, vehicle details, defects, and remarks.
- **DB Schema** found at `src/lib/sql/makeDb.sql` (trips) and the dated files beside it (everything else)
 
## O Auth Providers

1. Google


## Deployment
 
This project is ready to deploy on [Vercel](https://vercel.com):
 
1. Push your code to GitHub or GitLab
2. Import the project in Vercel
3. Create a Neon Db
4. Create a Google Geocoding API key, restricted and capped as in [docs/geocoding.md](docs/geocoding.md)
5. Configure environment variables (the Google key, Neon and Clerk credentials)
6. Deploy
 
## Running Tests

Tests use [Vitest](https://vitest.dev) and React Testing Library. The setup matches the invoices and clock-out-2 apps.

```bash
bun run test            # every project
bun run test:watch      # rerun on change
bun run test:coverage   # with the 100% coverage gate
bun run test:build      # next build, then check every page keeps a static shell
bun run typecheck
```

The suite is split into Vitest projects (see `vitest.config.mts`):

- `unit`: `tests/lib`, `tests/db`, `tests/dal`, `tests/actions`, plus `tests/no-async-pages.test.ts`, which fails if any page, layout or other route component under `src/app` is `async`.
- `components`: `tests/components`, rendered in jsdom.
- `app`: `tests/app`, covering pages, the layout, `proxy.ts` and the auth route.
- `build`: `tests/build/static-shell.test.ts`, which reads `.next/` after `next build`.

Every query on a driver-owned table must filter by the driver (`driverEmail = ${...}` on `PTTrips`, `driver_email = ${...}` on the `pt_*` tables), because the database has no row-level security. `tests/db/driver-scope.test.ts` reads every `sql` statement and fails when one doesn't; a new table goes in its `TABLES` list, and a query that really must cross drivers goes in its `ALLOW` list with a reason.

The database is never hit: `tests/db/sql-mock.ts` stands in for the `neon()` tagged template and records every query. In CI (`.github/workflows/tests.yml`), each project runs as its own job. A final job merges their coverage and fails below 100%. `scripts/check-untested-files.ts` then catches any source file that no test imports.

## Contact

- Email: patrick@patmac.ca
- GitHub: [pmacdon15](https://github.com/pmacdon15)

## License
 
This project is licensed under the MIT License - see the LICENSE file for details.
 
## Acknowledgments
 
- Built with Next.js, React, and other modern web technologies
- Created for truck drivers to simplify the pre-trip inspection process