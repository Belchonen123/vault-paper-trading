# Vault

Vault is a mobile-first paper trading platform built with Next.js, Convex, Clerk, and Alpaca's paper trading API. It gives people a brokerage-style trading experience (market prices that refresh every few seconds, watchlists, portfolio analytics, backtests, an AI assistant and order-ticket guardrails) without risking real money.

![Vault landing page](docs/screenshots/landing.png)

## The story

**The problem.** Most people learn to trade either with real money, which is expensive tuition, or on toy simulators that feel nothing like a broker. Vault is the middle path: a real broker API (Alpaca's paper account), real market prices and real order rules, with nothing at stake. It is also a portfolio piece, so the best parts had to be reachable in seconds without creating an account.

**What was hard.**

1. *Keeping broker keys away from the browser.* The first version streamed prices over a WebSocket opened in the browser, which meant any key given to that stream shipped to every visitor. Prices now go through a server route (`/api/market/prices`) and the keys never leave the server. The cost is that prices are polled every few seconds instead of streamed, and the interface says so.
2. *An open demo that cannot be abused.* The dashboard works without sign-in on one shared paper account, so every order is checked on the server (`lib/orders/validate.ts`): symbol, side, quantity, order type, price limits, and a per-visitor rate limit. A bad request gets a plain message, not a provider error.
3. *An automated trader that cannot run away.* Autopilot tests eight methods side by side. Each method can spend only its own budget, sell only shares it bought, trade once per market day, and every order is capped. If the market data is missing, nothing trades; it never falls back to invented prices. The decision step is a pure function with tests (`lib/autopilot/engine.ts`).
4. *Telling real numbers from generated ones.* The no-sign-up demo and the Bot Lab run on generated data, and each says so on the page. Autopilot and the backtester use real Alpaca bars. See "Honest status" below.

**How it fits together.**

```mermaid
flowchart LR
  subgraph Browser
    Demo["/demo (no sign-up, seeded data)"]
    App["/dashboard, /stocks (shared paper account)"]
    Lab["/lab (simulated leaderboard)"]
  end
  subgraph Next["Next.js server routes"]
    DemoAPI["/api/demo/*"]
    Prices["/api/market/prices"]
    Orders["/api/orders (validated, rate-limited)"]
    Chat["/api/assistant/chat"]
    Run["/api/autopilot/run (shared secret)"]
  end
  Demo --> DemoAPI --> Gen["Seeded generator"]
  App --> Prices --> Alpaca["Alpaca market data + paper trading"]
  App --> Orders --> Alpaca
  App --> Chat --> Claude["Anthropic Claude"]
  App <--> Convex["Convex: watchlists, alerts, briefings, autopilot books"]
  Lab --> Convex
  Cron["Convex cron, weekdays"] --> Run --> Alpaca
  Run --> Convex
```

## Honest status

- **Real:** market prices, the paper account, orders, the backtester and Autopilot all use Alpaca data. Tests cover the indicators, the backtest engine, order validation and the autopilot engine (`npm test`, 37 tests).
- **Generated:** `/demo` uses a seeded fictional portfolio. The Bot Lab at `/lab` is a simulation: its prices, trades and statistics come from a formula in `convex/bots.ts`, and every lab page carries a notice saying so.
- **Not built:** per-user brokerage accounts (every visitor shares one paper account), streaming prices, and sending Bot Lab orders to a broker.
- **Known gaps:** the Bot Lab admin functions in Convex are not yet restricted to admins, and 7 dependency advisories remain, all in build and lint tooling (the Sentry build plugin, ESLint, and the `ws` package inside Convex's client), none with a non-breaking fix yet. When no market data provider answers, prices are generated and labelled "Simulated" on screen.

## Live Demo

- Live site: https://vault-training.vercel.app
- Demo without sign-up: https://vault-training.vercel.app/demo
- Shared paper account: https://vault-training.vercel.app/dashboard (one Alpaca paper account shared by every visitor; no real money)
- Demo dashboard: `/demo`
- Demo stock detail: `/demo/stocks/AAPL`
- Demo orders: `/demo/orders`
- Demo analytics: `/demo/analytics`
- Demo assistant: `/demo/assistant`

The demo mode is built for recruiters and portfolio visitors. It uses a seeded six-month paper-trading account with realistic positions, orders, watchlists, alerts, analytics, and a portfolio assistant, all without Clerk sign-up.

## Screenshots

| Demo dashboard (`/demo`) | Autopilot (`/dashboard/autopilot`) |
|---|---|
| ![Demo dashboard](docs/screenshots/demo.png) | ![Autopilot](docs/screenshots/autopilot.png) |

| Bot Lab (`/lab`, simulated) | Demo on a phone |
|---|---|
| ![Bot Lab](docs/screenshots/lab.png) | ![Demo dashboard at phone width](docs/screenshots/mobile.png) |

## Stack

- Next.js 16 App Router, React 19
- TypeScript
- Tailwind CSS
- shadcn-style local UI primitives in `components/ui`
- Convex database and functions
- Clerk authentication
- Alpaca paper trading and market data APIs
- Alpaca crypto trading and crypto market data APIs
- Anthropic Claude portfolio assistant and personalized morning briefings
- Finnhub company profile, metrics, peers, and news data
- TradingView `lightweight-charts`
- Framer Motion
- Vercel Analytics
- Dynamic Open Graph images with `next/og`
- Sentry error tracking with source map upload
- PostHog product analytics and error-triggered session replay
- Vercel Speed Insights for Core Web Vitals

## Features

- Dark Robinhood-inspired landing page
- Public no-sign-up demo at `/demo` with realistic seeded trading data
- Dashboard and stock pages on one shared Alpaca paper account (no sign-in required); Clerk sign-in is available at `/sign-in`
- Portfolio value, buying power, cash, P&L, and history chart
- Backtesting engine for buy-and-hold, DCA, moving-average crossover, RSI reversion, and Bollinger breakout strategies
- No-code IF-THEN automation builder with visual triggers, conditions, actions, run logs, templates, and public sharing
- Daily AI market briefings at `/dashboard/briefing`, generated from positions, watchlists, Finnhub news, economic calendars, and Alpaca/Finnhub market context
- Autopilot at `/dashboard/autopilot`: eight methods tested side by side on real SPY prices, off by default
- Bot Lab at `/lab`: a **simulated** leaderboard of 10 strategies (generated prices and statistics, labelled as such on every page)
- Convex-backed custom watchlists with drag reorder
- Prices from Alpaca market data through a server route, refreshed every few seconds (the API keys never reach the browser)
- Stock detail page with star-to-watchlist action
- Stock and crypto detail pages with candlestick charts, stats, peers, and crypto-specific order UX
- Mobile bottom navigation with a More menu that reaches every dashboard page
- Full-screen mobile search
- Full-screen mobile order ticket sheet
- Operational banners for market closed, Alpaca outages, rate limits, and invalid keys
- `/api/health` for Alpaca and Convex checks
- SEO metadata, robots, sitemap, and OG images
- Public `/status` page with provider health checks
- Admin operator dashboard at `/admin`, gated by `ADMIN_USER_IDS`
- Structured JSON logs with API key, secret, bearer token, email, and request-body scrubbing

## Demo Mode

Demo mode shares the same product UI as the authenticated app, but routes reads and writes through demo-specific data instead of requiring Clerk, Convex user data, or a real Alpaca account.

- `/lib/demo/generator.ts` creates a deterministic fictional portfolio.
- `/api/demo/dashboard` returns the populated dashboard snapshot.
- `/api/demo/orders` returns paginated demo order history.
- `/api/demo/assistant` answers questions against the demo portfolio.
- Demo order actions update browser session state so visitors can place fake orders and see the result.
- Demo routes live under `/demo/*`, keeping them separate from authenticated `/dashboard/*` and `/stocks/*` routes.

## How This Was Built

Vault was built iteratively with Codex as a hands-on engineering partner: first the trading shell and Alpaca wrapper, then the dashboard, stock detail, orders, watchlists, notifications, analytics, assistant, and finally a recruiter-friendly public demo mode. The guiding product principle was simple: the app should show real behavior immediately, not hide the best work behind account creation.

```mermaid
flowchart LR
  Visitor["Portfolio visitor"] --> Landing["Landing page"]
  Landing --> Demo["/demo routes"]
  Demo --> DemoAPI["/api/demo/*"]
  DemoAPI --> Generator["Seeded demo data generator"]
  Demo --> UI["Shared dashboard, stock, orders, analytics UI"]
  User["Signed-in user"] --> Auth["Clerk auth"]
  Auth --> RealApp["/dashboard and /stocks routes"]
  RealApp --> Alpaca["Alpaca trading + market data"]
  RealApp --> Convex["Convex app data"]
  RealApp --> Anthropic["Claude assistant"]
```

### Tech Choices

- Next.js App Router keeps the marketing site, app routes, API routes, metadata, and OG images in one deployable application.
- Convex handles durable app data such as watchlists, notifications, alerts, and assistant chat history.
- Alpaca provides paper trading, account data, market data, crypto, options, and order flows.
- Clerk owns production authentication while `/demo` stays public for portfolio review.
- Anthropic powers the portfolio assistant for grounded account coaching.
- TradingView lightweight-charts gives fast financial charts without a heavy dashboard framework.

## Project Structure

```txt
app/                 App Router pages, route handlers, metadata routes
components/          UI, dashboard, watchlist, stock, landing components
components/ui/       Local reusable UI primitives
convex/              Convex schema and functions
hooks/               Client hooks
lib/                 Alpaca, logging, market status, utilities
lib/demo/            Seeded demo portfolio and trading-history generator
lib/backtest/        Backtest engine, strategies, and historical data loader
lib/automations/     Automation rule types, previews, templates, and evaluator
pages/               Minimal Pages Router compatibility files for the build
```

## Environment Variables

Create `.env.local` from `.env.example`.

```env
NEXT_PUBLIC_CONVEX_URL=
CONVEX_DEPLOYMENT=
CONVEX_DEPLOY_KEY=
APCA_API_KEY_ID=
APCA_API_SECRET_KEY=
ANTHROPIC_MODEL=
ANTHROPIC_FAST_MODEL=
FINNHUB_API_KEY=
ANTHROPIC_API_KEY=
ELEVENLABS_API_KEY=
NEXT_PUBLIC_SENTRY_DSN=
SENTRY_DSN=
SENTRY_ORG=
SENTRY_PROJECT=
SENTRY_AUTH_TOKEN=
SENTRY_SEND_DEFAULT_PII=false
NEXT_PUBLIC_POSTHOG_KEY=
NEXT_PUBLIC_POSTHOG_HOST=https://us.i.posthog.com
POSTHOG_KEY=
POSTHOG_HOST=https://us.i.posthog.com
ADMIN_USER_IDS=
OPERATOR_ALERT_EMAIL=
RESEND_AUDIENCE_ID=
ESTIMATED_ANTHROPIC_DAILY_USD=0
ESTIMATED_VERCEL_DAILY_USD=0
ESTIMATED_CONVEX_DAILY_USD=0
ESTIMATED_RESEND_DAILY_USD=0
AUTOMATION_EXECUTE_LIVE=false
BOT_LAB_EXECUTE_LIVE=false
NEXT_PUBLIC_GITHUB_REPO_URL=
RESEND_API_KEY=
NOTIFICATION_FROM_EMAIL=Vault <onboarding@resend.dev>
NOTIFICATION_TEST_EMAIL=
NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY=
CLERK_SECRET_KEY=
NEXT_PUBLIC_CLERK_SIGN_IN_URL=/sign-in
NEXT_PUBLIC_CLERK_SIGN_UP_URL=/sign-up
NEXT_PUBLIC_APP_URL=http://localhost:3000
```

For Vercel production, add the same variables in the Vercel dashboard:

- `NEXT_PUBLIC_CONVEX_URL`: Convex production URL
- `CONVEX_DEPLOYMENT`: Convex deployment name
- `CONVEX_DEPLOY_KEY`: Convex deploy key for production deploys
- `APCA_API_KEY_ID`: Alpaca paper API key
- `APCA_API_SECRET_KEY`: Alpaca paper API secret
- `ANTHROPIC_MODEL`: optional; the portfolio assistant model (default `claude-sonnet-5-5`)
- `ANTHROPIC_FAST_MODEL`: optional; quick answers, briefings and the Bot Lab journal (default `claude-haiku-5-5`). Set it on Convex as well.
- `FINNHUB_API_KEY`: Finnhub API key for stock profiles, stats, peers, and news
- `ANTHROPIC_API_KEY`: Anthropic API key for the Claude portfolio assistant at `/dashboard/assistant` and daily AI briefings
- `ELEVENLABS_API_KEY`: optional future upgrade path for higher-quality briefing audio; browser speech synthesis works without it
- `NEXT_PUBLIC_SENTRY_DSN` / `SENTRY_DSN`: Sentry DSN for browser and server error capture
- `SENTRY_ORG`, `SENTRY_PROJECT`, `SENTRY_AUTH_TOKEN`: Sentry source map upload settings for deploys
- `SENTRY_SEND_DEFAULT_PII`: keep `false` unless users explicitly opt in to email capture
- `NEXT_PUBLIC_POSTHOG_KEY`, `NEXT_PUBLIC_POSTHOG_HOST`: browser analytics and session replay
- `POSTHOG_KEY`, `POSTHOG_HOST`: server-side event capture
- `ADMIN_USER_IDS`: comma-separated Clerk user IDs allowed to access `/admin`; everyone else receives a 404
- `OPERATOR_ALERT_EMAIL`: email address paged by synthetic monitoring failures
- `RESEND_AUDIENCE_ID`: optional Resend audience used by `/status` subscriptions
- `ESTIMATED_*_DAILY_USD`: optional daily cost inputs for the admin burn chart
- `AUTOMATION_EXECUTE_LIVE`: keep `false` for demos; set `true` only when automation order actions should submit real Alpaca paper orders
- `BOT_LAB_EXECUTE_LIVE`: keep `false` to use Convex virtual accounting; set `true` only after reviewing Alpaca bot order tagging and reconciliation
- `NEXT_PUBLIC_GITHUB_REPO_URL`: optional source-code link for Bot Lab pages
- `RESEND_API_KEY`: Resend API key for notification emails
- `NOTIFICATION_FROM_EMAIL`: verified sender used for notification emails
- `NOTIFICATION_TEST_EMAIL`: optional fallback address for the test-email button
- `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY`: Clerk production publishable key
- `CLERK_SECRET_KEY`: Clerk production secret key
- `NEXT_PUBLIC_CLERK_SIGN_IN_URL`: `/sign-in`
- `NEXT_PUBLIC_CLERK_SIGN_UP_URL`: `/sign-up`
- `NEXT_PUBLIC_APP_URL`: deployed site URL

Never commit `.env.local`.

Alpaca keys are server-only. Earlier versions opened Alpaca's WebSocket from the browser, which needed the key pair in `NEXT_PUBLIC_` variables and so sent it to every visitor. That path is removed; prices come from `/api/market/prices`. Do not reintroduce a `NEXT_PUBLIC_` Alpaca key.

## Local Setup

```bash
npm install
cp .env.example .env.local
npx convex dev
npm run dev
```

On Windows PowerShell:

```powershell
Copy-Item .env.example .env.local
npx convex dev
npm run dev
```

Open `http://localhost:3000`. If another app owns port `3000`, run:

```bash
npx next dev -p 3004
```

## Convex

Local development:

```bash
npx convex dev
```

Production deploy:

```bash
npx convex deploy
```

Use a production Convex deploy key in CI or Vercel build settings.

## Autopilot experiments

`/dashboard/autopilot` runs eight trading methods side by side, every weekday at about 3:15 pm New York time: buy and hold (the yardstick), weekly dollar-cost averaging, two moving-average crossovers (20/50 and 50/200 days), two RSI mean-reversion settings (30/70 and 40/60) and two Bollinger breakouts (1 and 2 standard deviations), all on SPY with $1,000 each. Each method decides from real Alpaca daily bars using the same strategy code as the backtester (`lib/backtest/strategies`), and the page ranks them against simply holding SPY.

- **Off by default.** The owner turns it on and picks methods on the page, with an operator code.
- **Two modes.** *Simulate* records each trade at the day's price. *Paper orders* also sends a market order to the Alpaca paper account, and only works when the host sets `AUTOPILOT_PAPER_ORDERS=true`.
- **Guardrails.** A method can spend only its own budget, can sell only shares it bought, trades at most once a day, and every order is capped (default $2,500). If Alpaca has no data, nothing trades; the runner never falls back to made-up prices.
- **How it runs.** A Convex cron (`convex/crons.ts`) calls `POST /api/autopilot/run` with a shared secret; the step logic is pure and tested (`lib/autopilot/engine.ts`, `npm test`). Convex writes require the same secret.

Setup: set `AUTOPILOT_SERVER_SECRET` and `AUTOPILOT_OPERATOR_CODE` on the host, set `AUTOPILOT_SERVER_SECRET` and `AUTOPILOT_RUN_URL` on Convex, push the Convex functions, then turn it on from the page.

## Bot Lab

Bot Lab lives at `/lab`. It is a **simulation**: a demo of a strategy leaderboard (ranking, equity curves, risk statistics, a daily journal), not a record of trades.

- Prices, signals, backtest figures and the significance statistics are generated by a formula in `convex/bots.ts`. No market data is read and no orders are sent to a broker.
- Every lab page shows a "Simulated demo" notice (`components/bots/simulation-notice.tsx`) and points to Autopilot for strategies run on real prices.
- Convex jobs advance the simulation every minute, snapshot it daily and write a journal entry.
- Admin controls are at `/admin/bots` for configured `ADMIN_USER_IDS`.
- The real version of this idea is Autopilot (above). Rebuilding the lab on the autopilot engine is the upgrade path.

## Deployment

1. Create or link a Vercel project.
2. Add all environment variables in Vercel for Production and Preview.
3. Deploy Convex production:

```bash
npx convex deploy
```

4. Deploy the app:

```bash
npx vercel --prod --yes
```

Preview deployments are enabled automatically when the Vercel project is connected to GitHub. Every PR gets its own preview URL.

## Health Checks

```bash
curl /api/health
```

The health endpoint checks:

- Alpaca credentials and clock endpoint
- Convex URL reachability
- Anthropic assistant API
- Finnhub market/news API

Public status page:

```txt
/status
```

Operator dashboard:

```txt
/admin
```

The admin route is intentionally invisible to non-admins. Set `ADMIN_USER_IDS` to your Clerk user ID before opening it.

## Daily AI Briefings

Convex runs the morning briefing action daily at 7:00 AM ET during US daylight time and checks major-market smart triggers every 30 minutes. Each opted-in user gets one markdown briefing stored in Convex, with optional email delivery through Resend.

- Briefing page: `/dashboard/briefing`
- Dashboard widget: appears when today's briefing is ready and unread
- Preferences: `/profile/notifications`
- Required for live AI output: `ANTHROPIC_API_KEY`
- Required for news/calendar context: `FINNHUB_API_KEY`
- Required for email delivery: `RESEND_API_KEY`, `NOTIFICATION_FROM_EMAIL`, and either a user email preference or `NOTIFICATION_TEST_EMAIL`
- Audio playback uses the browser SpeechSynthesis API by default, so it works without paid audio infrastructure
- Cost control: the scheduled job uses Haiku for v1 batch generation and limits symbol/news context to keep each briefing under the target production cost

Observability verification:

```bash
curl /api/test-error
```

That route intentionally returns `500` and captures `Vault synthetic Sentry verification error` in Sentry.

Sentry alerting is configured in the Sentry dashboard, not source code. Create an alert rule for this project: when events exceed `5/minute`, notify `OPERATOR_ALERT_EMAIL`.

PostHog events tracked by Vault:

- `signup_completed`
- `first_trade_placed`
- `watchlist_created`
- `alert_set`
- `assistant_message_sent`
- `demo_started`
- `demo_signup_clicked`
- `subscription_upgraded`

Recommended PostHog funnel:

```txt
visitor -> demo_started -> signup_completed -> first_trade_placed -> second_trade -> 7_day_retention
```

Vercel Speed Insights tracks Core Web Vitals per route. Budgets: LCP `<2.5s`, INP/FID `<100ms target`, CLS `<0.1`; review week-over-week regressions in the Vercel dashboard.

Simulation helpers:

- `/api/dashboard?simulate=market-closed`
- `/api/dashboard?simulate=alpaca-down`
- `/api/dashboard?simulate=rate-limit`
- `/api/dashboard?simulate=invalid-keys`
- `/api/dashboard?simulate=zero-buying-power`

## Quality

```bash
npm run lint
npm run typecheck
npm test
npm run build
```

Lighthouse should be run against production or a local production server:

```bash
npm run build
npm run start
npx lighthouse http://localhost:3000 --view
```

## Contributing

- Keep secrets out of source control.
- Keep route handlers defensive and scrub server logs.
- Prefer typed safe responses over raw provider errors.
- Use content-shaped skeletons instead of spinners.
- Maintain mobile usability at 375px width.

## Roadmap

- Options paper trading
- Crypto watchlists
- News feed and catalyst timeline
- Order history and fills
- More advanced portfolio attribution
- Real-time streaming through a server-side relay that keeps the Alpaca keys off the browser
- Broker connection settings page
- Public share cards for watchlists and performance

## Disclaimer

Paper trading only. Not affiliated with Alpaca, Robinhood, or any broker. Educational use.
