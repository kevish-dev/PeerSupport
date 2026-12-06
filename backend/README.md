# PeerSupport — Booking & Availability System

A real-time booking and availability management system for peer-to-peer mentoring.

## Architecture

- **Backend**: Node.js + Express + Prisma + PostgreSQL
- **Frontend**: React (Next.js 14) + Tailwind CSS
- **Real-time**: Socket.io

### Key Design Decisions

- **Slots are never stored** — they are generated on-demand from availability windows minus existing bookings
- **SELECT FOR UPDATE** — PostgreSQL row-level locking prevents double-booking under concurrency
- **UTC storage** — all datetimes stored in UTC, converted to/from IST at the API boundary
- **Service table** — 6 fixed services seeded in the database (not enum-based)

## Setup

### Prerequisites

- Node.js 18+
- Docker Desktop (for the local PostgreSQL database)

### Environment Variables

**Backend** (`backend/.env`):

```env
DATABASE_URL=postgresql://peersupport:peersupport_dev_password@localhost:5432/peersupport?schema=public
PORT=8080
FRONTEND_URL=http://localhost:3000
JWT_SECRET=your_jwt_secret
JWT_REFRESH_SECRET=your_refresh_secret
CLIENT_URL=http://localhost:3000
RAZORPAY_KEY_ID=rzp_test_xxx
RAZORPAY_KEY_SECRET=xxx
```

**Frontend** (`frontend/.env`):

```env
NEXT_PUBLIC_API_BASE_URL=http://localhost:8080/api
NEXT_PUBLIC_RAZORPAY_KEY_ID=rzp_test_xxx
```

### Installation

```bash
# Start the local PostgreSQL database
cd backend
npm run db:up

# Backend API runs directly on your machine
npm install
# For a new, empty local database, initialize the schema and record the additive migration
npx prisma db push
npx prisma migrate resolve --applied 20261206000000_staff_permissions_and_operations
npm run db:seed    # Seeds the 6 fixed services
npm run dev

# Frontend
cd frontend
npm install
npm run dev
```

The API is intentionally not Dockerized. It connects to the PostgreSQL
container through `localhost:5432`; Docker is used only for the local database.

### Staff and maintenance setup

Run migration commands from a clean checkout so Prisma only sees the migration files shipped with the project.

For an existing deployment with Prisma migration history, apply the additive migration
with `npx prisma migrate deploy`. If an existing database was initialized with
`db push` and has no migration history, apply the migration SQL against the
pre-upgrade schema and then record it with `prisma migrate resolve --applied`
using the migration name above.

Once the schema is upgraded, promote the first Super Admin from an existing
active Admin account:

```bash
cd backend
node scripts/bootstrap-super-admin.js existing-admin@example.com
```

Sign in again to manage user invitations and role changes under **Admin → Users**.
**Admin → Settings** contains email routing and read-only maintenance. Under
**Mentor verification**, Super Admins can enable automatic approval for new
mentor accounts. The setting is off by default. Onboarding still applies, and
mentors who already have an account keep their existing approval status.

**Admin → Settings → Activity log** shows staff account events and operational
changes. Super Admins can filter by role, outcome, date, or record ID. New audit
records capture the staff role at the time of the action. Logs include useful
status changes and record IDs while omitting credentials, ticket messages, and
payment references.

The email worker
uses the existing `SMTP_*` environment variables to deliver email invitations and
notifications. During maintenance the API blocks new checkout and transactional
edits while existing meetings, support, and outstanding payment checks continue.
In **Admin → Payments**, use **Needs refund review** to find charges made for a
booking that could no longer be confirmed. Refund those charges in Razorpay.

Useful database commands:

```bash
npm run db:logs    # Follow PostgreSQL logs
npm run db:down    # Stop the database; data remains in the Docker volume
```

### Running Tests

```bash
cd backend
npm test   # Runs slot generation unit tests (Node.js test runner)
```

## API Endpoints (V2)

All V2 endpoints are prefixed with `/api/v2`.

### Public

| Method | Path           | Description                |
| ------ | -------------- | -------------------------- |
| GET    | `/v2/services` | List all 6 seeded services |

### Mentor (auth + MENTOR role)

| Method | Path                      | Description                      |
| ------ | ------------------------- | -------------------------------- |
| GET    | `/v2/mentor/services`     | Get mentor's configured services |
| PUT    | `/v2/mentor/services`     | Upsert service configs           |
| GET    | `/v2/mentor/availability` | Get availability windows         |
| PUT    | `/v2/mentor/availability` | Replace availability windows     |

### Slots & Bookings (auth required)

| Method | Path                                     | Description              |
| ------ | ---------------------------------------- | ------------------------ |
| GET    | `/v2/mentors/:id/slots?serviceId=&date=` | Generate available slots |
| POST   | `/v2/bookings`                           | Create booking (MENTEE)  |
| GET    | `/v2/bookings/:id`                       | Get booking details      |
| PATCH  | `/v2/bookings/:id/cancel`                | Cancel booking (MENTOR)  |
| PATCH  | `/v2/bookings/:id/reschedule`            | Reschedule booking       |

### Socket.io Events

**Client → Server:**

- `join-mentor-room(mentorProfileId)` — Join a mentor's room for real-time updates
- `leave-mentor-room(mentorProfileId)` — Leave a mentor's room

**Server → Client (room: `mentor:{mentorId}`):**

- `slot-update` — `{ event: 'slot-update', startTime, endTime, serviceId, action: 'taken'|'released' }`

## Slot Generation Algorithm

```
for each availability window matching the date:
  cursor = window.startTime
  while cursor + duration <= window.endTime:
    slot = [cursor, cursor + duration]
    if slot is >= 15 minutes from now AND
       no existing booking overlaps (startA < endB AND endA > startB):
      → include slot
    cursor += duration + buffer
```

## Project Structure

```
backend/
├── prisma/
│   ├── schema.prisma          # Database schema
├── src/
│   ├── config/
│   │   ├── database.js        # Prisma client
│   │   └── socket.js          # Socket.io server
│   ├── utils/
│   │   ├── slotGenerator.js   # On-demand slot generation
│   │   ├── conflictGuard.js   # SELECT FOR UPDATE locking
│   │   └── timezoneUtils.js   # IST ↔ UTC conversion
│   ├── validators/
│   │   └── v2.validator.js    # Zod schemas
│   ├── services/v2/           # Business logic
│   ├── controllers/v2/        # Route handlers
│   ├── routes/v2/             # Route definitions
│   └── __tests__/
│       └── slotGenerator.test.js
│
frontend/
├── lib/
│   ├── api.js                 # API client (v2Api)
│   └── useSocket.js           # Socket.io React hook
├── components/
│   ├── mentor/v2/
│   │   ├── ServiceConfigPanel.js
│   │   └── AvailabilityCalendar.js
│   └── mentee/v2/
│       └── MentorBookingPage.js
└── app/
    ├── mentor/availability/   # Mentor dashboard
    └── mentee/book/[id]/      # Mentee booking flow
```

deploy check
