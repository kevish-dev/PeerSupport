# PeerSupport

PeerSupport connects MBA aspirants with mentors for CAT preparation, B-school selection, application reviews and mock interviews. Aspirants can browse public profiles, book sessions and leave feedback. Mentors manage their services, availability, bookings and earnings.

The [Preparation Hub](frontend/app/resources) includes blogs, preparation tools and a personalised MBA Transition Guide. The guide runs in the browser and uses the print dialog to save a PDF.

## Run locally

Use **Node.js 22.12 or newer in the 22.x line** and npm. The frontend and backend have separate lockfiles. Run each set of commands from the repository root in a fresh terminal.

### Frontend

For a quick look at the landing page, bundled blogs or transition guide, start here. Live mentor data, authentication and bookings require the API.

```sh
cd frontend
cp -n .env.example .env.local
```

Set these values in `frontend/.env.local`. Keep private credentials out of `NEXT_PUBLIC_*` variables because the browser can read them.

```dotenv
NEXT_PUBLIC_API_BASE_URL=http://localhost:8080/api
NEXT_PUBLIC_SITE_URL=http://localhost:3000
NEXT_PUBLIC_SITE_INDEXABLE=false
```

In the same terminal, run the following commands.

```sh
npm ci
npm run dev
```

Open [PeerSupport](http://localhost:3000) or visit the [Preparation Hub](http://localhost:3000/resources) for blogs and the [MBA Transition Guide](http://localhost:3000/resources#mba-transition-guide). Restart the frontend after changing environment variables.

### Backend and PostgreSQL

Use Docker with Compose for the included PostgreSQL 16 service, or supply an existing local PostgreSQL database. The API runs directly on your machine.

```sh
cd backend
cp -n .env.example .env
```

**Set `DATABASE_URL` before running `npm ci`.** The install step generates Prisma Client and loads [Prisma configuration](backend/prisma.config.js). Replace the example database URL with one for your own development database. Never run local migrations or seed scripts against production.

For the included [Compose service](backend/docker-compose.yml), use matching values in `backend/.env`. Replace each placeholder before continuing. A hex password avoids URL escaping.

```dotenv
NODE_ENV=development
PORT=8080
FRONTEND_URL=http://localhost:3000
POSTGRES_DB=peersupport
POSTGRES_USER=peersupport
POSTGRES_PASSWORD=REPLACE_WITH_LOCAL_PASSWORD
DATABASE_URL=postgresql://peersupport:REPLACE_WITH_LOCAL_PASSWORD@localhost:5432/peersupport?schema=public
JWT_SECRET=REPLACE_WITH_ACCESS_SECRET
JWT_REFRESH_SECRET=REPLACE_WITH_REFRESH_SECRET
SESSION_SECRET=REPLACE_WITH_SESSION_SECRET
```

Generate a separate value for each secret and the database password by running this command once per value.

```sh
node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"
```

In the backend terminal, install dependencies and start the database. Skip the two Docker commands if you already have PostgreSQL running.

```sh
npm ci
npm run db:up
docker compose ps
```

Wait for the database to report `healthy`. Apply the existing migrations, then start the API.

```sh
npx prisma migrate deploy
npm run dev
```

Check [API health](http://localhost:8080/api/health) and [database readiness](http://localhost:8080/api/ready). A ready database returns `{"ready":true}`. If the directory is empty, review the [seed script](backend/prisma/seed.js) before optionally running `npm run db:seed` on a fresh local database. It creates sample accounts and booking records and may fail on repeated runs.

To stop the servers, press Ctrl+C in each terminal. Run `npm run db:down` from `backend` to stop the Compose service. The named database volume persists.

## Where to make changes

| Area | Starting point |
| --- | --- |
| Pages and layouts | [frontend/app](frontend/app) uses Next.js 14 App Router and React 18. Role-specific routes live under `mentee`, `mentor` and `admin`. |
| Shared UI | [frontend/components](frontend/components) uses CSS Modules and Tailwind. Shared theme values live in [globals.css](frontend/app/globals.css). |
| Browser state and requests | [Zustand stores](frontend/store) and the [API client](frontend/lib/api.js) handle session state and credentialed requests. |
| Blogs | [Blog catalogue](frontend/lib/blogs.js), [reader](frontend/app/resources/%5Bslug%5D) and [cover images](frontend/public/blogs). The Hub also lists published API posts. |
| API and real-time events | [Express server](backend/src/server.js), [route registry](backend/src/routes/index.routes.js), [services](backend/src/services) and [Socket.IO](backend/src/config/socket.js). |
| Data and background work | [Prisma schema](backend/prisma/schema.prisma), [migrations](backend/prisma/migrations) and [scheduled jobs](backend/src/jobs). |
| Operations | [Monitoring configuration and dashboards](monitoring) and [GitHub Actions](.github/workflows). |

## Integrations

The [backend environment template](backend/.env.example) and [frontend environment template](frontend/.env.example) list the available settings. Keep credentials and calendar tokens out of version control. Use test accounts and sandbox credentials during development.

| Feature | Configuration |
| --- | --- |
| Google sign-in | Set the Google client ID and secret. Register `http://localhost:8080/api/auth/google/callback` as the local redirect URI. |
| Email and calendar | Configure SMTP for mail and Google Calendar credentials for calendar events. |
| Uploads and video sessions | Configure Cloudinary for uploads and Agora for live calls. |
| Payments and payouts | Review the Cashfree feature flags and Razorpay settings before testing payment flows. Leave live transactions disabled locally. |

### Small real-payment checks

The temporary `LOW_VALUE_SERVICES_ENABLED` switch defaults to true. Mentors can list ₹1–₹10 in addition to ₹50–₹2,000, with up to two decimal places. These listings are public and use normal checkout. Deactivate or reprice them before setting the switch to false. Existing bookings retain their captured amounts.

1. Keep local development in sandbox. For production use the protected `BACKEND_ENV` secret with `CASHFREE_ENV=production`, `CASHFREE_LIVE_ENABLED=true`, `CASHFREE_CHECKOUT_ENABLED=true`, `CASHFREE_REFUNDS_ENABLED=true` and `CASHFREE_PAYOUTS_ENABLED=true`. Configure separate production PG and Payout credentials from the environment template, verify the HTTPS `FRONTEND_URL` and register the domain in Cashfree. The deployment configuration report checks presence and flags only.

   The deployment also accepts repository Actions secrets, leaving `BACKEND_ENV` intact.

   - `CASHFREE_LIVE_SETTINGS` contains the five settings above in dotenv format and optionally `LOW_VALUE_SERVICES_ENABLED`. Without it, deployment keeps the base configuration.
   - Provide `CASHFREE_PG_CLIENT_ID` and `CASHFREE_PG_CLIENT_SECRET` as individual Actions secrets, or include both in one dotenv secret named `CASHFREE_LIVE_CREDENTIALS`. Use one source only. Webhook verification defaults to the PG client secret. If a separate signing secret is configured, supply `CASHFREE_PG_WEBHOOK_SECRET` through the same source.
   - Add `CASHFREE_PAYOUT_CREDENTIALS` later with `CASHFREE_PAYOUT_CLIENT_ID` and `CASHFREE_PAYOUT_CLIENT_SECRET`. Include the production payout webhook secret and fund source if configured. Existing installations can keep all credentials together in `CASHFREE_LIVE_CREDENTIALS`. Supply payout keys in only one place.

   Use only fresh production credentials. Redeploy after changing a secret. To pause a live override, set its live switch to false and redeploy. Remove the override only after reconciling open transactions.
2. Configure signed PG and Payout webhooks at `/api/payments/cashfree/webhook` and `/api/payouts/cashfree/webhook` on the API host. Match the dashboard environment to the deployed mode and PG key pair. Check the non-secret configuration report in Backend Deploy. A GET returns 404 and unsigned POSTs return 401 by design. For a failed test, check the delivery status in Cashfree's webhook logs. Never log signing keys, signatures or payment bodies. Link the verified production beneficiary to the approved mentor. Confirm the payout approval setting before testing.
3. Book a ₹10 service as a mentee and confirm ₹8.70 pending after the 13% fee. Complete the meeting, submit mentor feedback and check the mentee's copy. The booking must remain ineligible until both feedback and the earnings hold are satisfied. The hold defaults to 48 hours from completion. Avoid changing the global hold for a single test.
4. Request at least ₹1 from eligible funds. Confirm approval and Cashfree's final transfer status before reconciling the wallet. A ₹1 booking earns ₹0.87 and must accumulate with other earnings.

## Checks before submitting changes

Run the checks relevant to your changes from the indicated directory.

| Directory | Command | Purpose |
| --- | --- | --- |
| `frontend` | `npm run build` | Compile the production app. Keep the API available for pages that load public data. |
| `frontend` | `npm start` | Serve the completed build after stopping the development server on port 3000. |
| `backend` | `npx prisma validate` | Validate the schema and configuration. |
| `backend` | `npm run db:generate` | Regenerate Prisma Client after schema changes. |
| `backend` | `node --check src/server.js` | Check the server entry point for syntax errors. |

Backend CI runs `node --test test/payment-flow.test.js` with a disposable PostgreSQL database and simulated Cashfree. For the same integration check locally, follow the schema and wallet trigger setup in the workflow and set `PAYMENT_TEST_DATABASE_URL` to a fresh local `ps_payment_test` database. Without that variable only the pricing test runs. Check changed flows in a browser at desktop and phone widths. For booking changes, verify the same booking from both mentor and mentee accounts.

[Backend CI](.github/workflows/backend-ci.yml) checks qualifying pushes and pull requests targeting `main`. A successful qualifying push to `main` triggers [backend deployment](.github/workflows/backend-deploy.yml), which applies migrations and reloads the API with PM2.
