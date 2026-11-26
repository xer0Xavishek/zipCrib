# ZipCrib

> **"Airbnb for warehousing & logistics"** — connects homeowners with idle ground-floor spaces to small e-commerce / f-commerce sellers who need affordable storage near their customers in Dhaka, Bangladesh.

**Course:** CSE471, Fall 2026 | **Group 02, Lab Section 12**  
**Team:** Sreema Roy · Avishek Biswas · Tabassum Subah Upoma · Mohammad Zubair Zaman

---

## Project structure

```
zipcrib/
├── client/                      React + Vite + Tailwind (static build)
│   ├── src/
│   │   ├── api/index.js         shared axios instance
│   │   ├── components/          shared UI components (Button, Card, …)
│   │   ├── context/             AuthContext
│   │   ├── layouts/             PublicLayout, DashboardLayout
│   │   ├── pages/
│   │   │   ├── public/          landing, search, listing detail, login/signup
│   │   │   ├── brand/           bookings, wishlist, courier estimator, …
│   │   │   ├── owner/           spaces, editor, calendar, earnings, …
│   │   │   └── admin/           users, listings, disputes, …
│   │   ├── hooks/
│   │   └── utils/
│   ├── index.html
│   ├── tailwind.config.js       design tokens (Solarized light + sage green)
│   ├── vite.config.js           dev proxy → localhost:5000
│   └── vercel.json
│
├── server/                      Express + Mongoose (serverless functions on Vercel)
│   ├── src/
│   │   ├── config/
│   │   │   ├── env.js           load & validate all env variables
│   │   │   └── db.js            cached Mongoose connection (serverless-safe)
│   │   ├── middleware/
│   │   │   ├── errorHandler.js  central error handler (must be last)
│   │   │   └── requestLogger.js method + path + status + duration
│   │   ├── routes/
│   │   │   └── health.js        GET /api/health
│   │   ├── models/              Mongoose schemas (one file per collection)
│   │   ├── controllers/         thin handlers — call services, return JSON
│   │   ├── services/            business logic (gemini, notify, geo, cloudinary)
│   │   ├── jobs/                cron jobs (recurring billing)
│   │   ├── utils/
│   │   │   └── asyncHandler.js  wraps async routes so errors reach errorHandler
│   │   ├── app.js               Express app factory (no listen())
│   │   └── server.js            local dev entry — connects DB then listens
│   ├── api/
│   │   └── index.js             Vercel serverless entry — exports the Express app
│   └── vercel.json
│
├── plan/                        Project plan and design reference files
├── .gitignore
└── README.md                    ← you are here
```

---

## Prerequisites

| Tool | Version |
|---|---|
| Node.js | 20 LTS or later |
| npm | 10 or later |
| MongoDB Atlas account | free tier is fine |
| (Optional) Cloudinary, Stripe, Resend, Google Cloud, Gemini accounts | needed only when you work on those features |

---

## First-time setup

```bash
# 1. Clone the repo (each team member from their own GitHub account)
git clone <repo-url>
cd zipcrib

# 2. Install client dependencies
cd client
npm install

# 3. Set up client environment variables
cp .env.example .env
# Leave VITE_API_URL empty in development (the Vite proxy handles it)

# 4. Install server dependencies
cd ../server
npm install

# 5. Set up server environment variables
cp .env.example .env
# Edit .env — at minimum fill in MONGODB_URI, JWT_SECRET and CLIENT_URL

# 6. (One-time) Seed the first admin user from ADMIN_* env variables
npm run seed:admin

# 7. (Optional one-time) Seed seasonal events and courier coverage rows
npm run seed:ref
```

---

## Running locally

Open **two terminals**:

```bash
# Terminal 1 — Start the Express API (port 5000)
cd server
npm run dev
# → Server running → http://localhost:5000
# → Health check  → http://localhost:5000/api/health

# Terminal 2 — Start the React client (port 5173)
cd client
npm run dev
# → http://localhost:5173
```

The Vite dev server proxies `/api/*` requests to `http://localhost:5000`, so
no CORS issues on localhost and no need to set `VITE_API_URL` in development.

### Verify everything works

- Open `http://localhost:5173` → you should see the ZipCrib placeholder page.
- Click "Check API health →" or open `http://localhost:5000/api/health` → you should see `{ "success": true, "data": { "status": "ok", … } }`.

---

## Building for production

```bash
# Build the React client (outputs to client/dist/)
cd client
npm run build
```

The Express server runs as-is on Vercel serverless functions — no build step needed.

---

## Vercel deployment

This is a monorepo with **two separate Vercel projects**:

| Project | Root directory | Framework |
|---|---|---|
| zipcrib-client | `client/` | Vite |
| zipcrib-server | `server/` | Node.js (serverless) |

Steps:
1. Import the GitHub repo twice on vercel.com, once per project.
2. Set the Root Directory for each project (`client` / `server`).
3. Add all environment variables from `.env.example` in the Vercel dashboard.
4. Set `CLIENT_URL` on the server project to the client's Vercel URL.
5. Set `VITE_API_URL` on the client project to the server's Vercel URL.

---

## API conventions

- Prefix: `/api`
- Every response: `{ success: boolean, data?: any, message?: string }`
- Errors: `{ success: false, message: string, errors?: object[] }`
- Auth: JWT in `httpOnly` cookie; protected routes use `requireAuth` middleware
- Pagination: `?page=1&limit=12`
- Validation: `express-validator`; returns 400 with field-level error messages

---

## Design tokens (Tailwind classes)

| Token | Class | Value |
|---|---|---|
| Page background | `bg-bg` | `#FDF6E3` |
| Alt surface / borders | `bg-surface-alt` / `border-surface-alt` | `#EEE8D5` |
| Heading text | `text-heading` | `#073642` |
| Body text | `text-body` | `#586E75` |
| Primary button/link | `bg-primary` / `text-primary` | `#4F6F4B` |
| Primary hover | `hover:bg-primary-hover` | `#3F5B3A` |
| Sage fill (chips) | `bg-sage-fill` | `#9CAF88` |
| Sage tint (hover bg) | `bg-sage-tint` | `#E3EAD9` |
| Orange highlight | `text-highlight` / `bg-highlight` | `#CB4B16` |
| Error | `text-error` | `#DC322F` |

**Fonts:** `font-display` (Newsreader) · `font-sans` (Inter) · `font-bangla` (Noto Sans Bengali)  
**Card shorthand:** `className="card"` applies `bg-white rounded-card border border-surface-alt shadow-card`

---

## Feature assignments

| Member | Feature | Module |
|---|---|---|
| **Sreema** | Space Listing Management | 1 |
| | AI Space Matchmaker | 2 |
| | Availability & Handover Scheduling | 3 |
| | Owner Earnings Dashboard | 3 |
| **Avishek** | Map Search & Filters | 1 |
| | AI Listing Assistant | 2 |
| | Notification Center | 3 |
| | Chat & AI Dispute Triage | 3 |
| **Tabassum** | Booking Request Workflow | 1 |
| | Online Payment with Deposit (Stripe) | 2 |
| | AI Rental Agreement Generator | 3 |
| | Recurring Billing & Invoices | 3 |
| **Zubair** | Inventory Check-in/out & Returns Log | 1 |
| | AI Review Analysis & Abuse Detection | 2 |
| | Courier Coverage & Cost Estimator | 3 |
| | Compare, Wishlist & Saved-Search Alerts | 3 |

---

## Hard rules (everyone read this)

1. **No hardcoded data.** Everything in the UI comes from MongoDB. Show an empty state if there is no data.
2. **Real CRUD end-to-end** — UI → API → DB. No mock responses.
3. **Simple code.** Small functions, clear names, short comments explaining *why*.
4. **No secrets in the client.** Gemini, Stripe, Resend and Cloudinary keys are server-only.
5. **No `git commit` / `git push` by the agent.** Each team member commits their own work.
6. **Don't touch another member's files** without agreement. Note the smallest possible cross-feature change.
7. **Never hardcode a Gemini model name.** Always read it from `process.env.GEMINI_MODEL`.
8. **OpenStreetMap rules:** always show attribution; call Nominatim/OSRM only from `services/geo.js`; include `MAP_CONTACT_EMAIL` in User-Agent; cache results in MongoDB; never use Nominatim for keystroke autocomplete.
