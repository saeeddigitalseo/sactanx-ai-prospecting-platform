# SactanX — AI Prospecting, Website Generation & Personalized Outreach Platform

## Phase 1 & 2: System Architecture & Environment Audit

### 1. Environment & Integration Inspection

| Layer | Detected Status | Strategy in SactanX Platform |
|---|---|---|
| **OS / Workspace** | Windows / macOS / Linux compatible | Node.js 22 LTS (portable or system install) |
| **Runtime** | Node.js v22 LTS + built-in `node:sqlite` | Unified TypeScript Next.js 15 App Router full-stack server + modular `src/lib/` engines |
| **Database** | Local embedded SQLite (`data/sactanx.db`) + Supabase ready | Instant zero-config SQLite persistence locally + production Supabase PostgreSQL migration (`supabase/migrations/001_initial_schema.sql`) |
| **AI Engine** | `GEMINI_API_KEY` via `.env.local` | Official Gemini REST client (`gemini-2.5-flash`) + grounded industry-intelligence synthesizer fallback |
| **Business Discovery** | `GOOGLE_PLACES_API_KEY`, `YELP_API_KEY`, `BING_SEARCH_API_KEY` | Multi-source Discovery Adapter Registry supporting Pakistan & global markets + live zero-key **OpenStreetMap Overpass/Nominatim** connector + manual public-directory intake |
| **Website Detection** | `SERPER_API_KEY` / `GOOGLE_CSE_API_KEY` | 6-step verification pipeline: GBP field check → exact name search → name+city search → social & directory portal separation → parked-domain & live HTTP/SSL/DOM health check → strict 5-state classification gate |
| **Contact & Email Verification** | `HUNTER_API_KEY`, `APOLLO_API_KEY`, `ZEROBOUNCE_API_KEY`, `NEVERBOUNCE_API_KEY`, `BOUNCER_API_KEY` | Provider adapters for Hunter, Apollo, ZeroBounce, NeverBounce, Bouncer + built-in **real RFC syntax + disposable filter + live DNS MX record resolver** (`node:dns`) |
| **Website Preview & Deployment** | `NETLIFY_AUTH_TOKEN` / `VERCEL_TOKEN` | Built-in live multi-page static preview server (`/preview/<slug>/`) + automated Quality Gate + one-click Netlify & Vercel staging deploy API (strictly gated behind human approval, auto-syncing draft preview URLs) |
| **Email Outreach** | `RESEND_API_KEY` / `SMTP_*` | Mandatory Human Approval Gate + Resend / SMTP / Safe-Mode Dry-Run sender + automated 4-business-day & 7-business-day follow-up scheduler (`POST /api/outreach/process-followups`) + permanent opt-out suppression list |

---

### 2. Modular Architecture Diagram

```
+-----------------------------------------------------------------------------------+
|                        SACTANX PLATFORM (Next.js 15 + TS)                         |
|  Brand: #1E232B Background | #FF6A00 Accent | #FFFFFF / Light Grey | Poppins      |
+-----------------------------------------------------------------------------------+
|  UI MODULES (src/app/)                                                            |
|  [Overview KPIs] [Campaigns & Discovery] [Leads CRM] [Prototype Manager]          |
|  [Human Approval Workbench] [Email & Follow-ups] [Integrations & Compliance]      |
|  [Live Multi-Page Prototype Previewer: /preview/[slug]/[...page]]                 |
+-----------------------------------------+-----------------------------------------+
                                          | REST API Routes (src/app/api/*)
+-----------------------------------------v-----------------------------------------+
|                        MODULAR SERVER ENGINES (src/lib/)                          |
|                                                                                   |
|  1. discovery/        Multi-source adapters (Google Places, Yelp, OSM, Directory) |
|                       + Deduplication + Per-field Data Provenance                 |
|  2. detection/        6-Step Website Verification (GBP -> Web -> Local -> Social  |
|                       -> Live HTTP/SSL/DOM -> 5-State Strict Classifier)          |
|  3. contacts/         Hunter/Apollo Email Discovery + ZeroBounce/NeverBounce/     |
|                       Bouncer + Live DNS MX Verifier + Lead Scoring + Suppression |
|  4. research/         AI Business Research Brief (Gemini API + Strict Anti-       |
|                       Hallucination Guardrails + Industry Sitemap Planner)        |
|  5. generator/        Multi-Page Industry-Distinct Website Prototype Generator    |
|                       (Real Estate, Restaurant, Dental, Auto, Legal, General)     |
|                       + Automated Link/SEO/A11y/Disclaimer QA Engine              |
|  6. deployment/       Isolated Preview Host (/preview/[slug]) + Netlify/Vercel    |
|                       Staging Deployer (Approval-Gated) + ZIP Bundle Exporter     |
|  7. outreach/         60-110 Word Cold Email Composer + Compliance Linter +       |
|                       Human Approval Workflow + 4d/7d Business-Day Follow-Ups     |
+-----------------------------------------+-----------------------------------------+
                                          |
+-----------------------------------------v-----------------------------------------+
|  DATA & STORAGE LAYER                                                             |
|  - SQLite (data/sactanx.db via Node 22 built-in node:sqlite)                      |
|  - Supabase PostgreSQL Migration (supabase/migrations/001_initial_schema.sql)     |
|  - Generated Multi-Page Static Sites (generated-sites/<slug>/)                    |
+-----------------------------------------------------------------------------------+
```

---

### 3. Strict Quality, Ethics & Compliance Guardrails

1. **Website Detection Gate**: Never assumes missing GBP website = no website. Only `NO_WEBSITE_FOUND` leads enter prototype generation.
2. **Zero Fabrication Policy**: Never invents emails, owner names, property prices, customer reviews, certifications, doctor credentials, awards, or years in business. Missing details use clearly marked `[Placeholder]` tags.
3. **Demo Prototype Transparency**: Every generated website carries a clear top banner & footer notice identifying it as an unsolicited design concept by SactanX, hosted on an isolated staging URL—never impersonating or connecting to a client's domain.
4. **Human Approval Mandatory**: All generated emails enter `AWAITING_APPROVAL` and cannot be sent until explicitly approved (`APPROVE & SEND`).
5. **Email Compliance**: Enforces verified `VALID` email status, checks `suppression_list`, appends sender identity + one-click `/unsubscribe` link, exposes SPF/DKIM/DMARC checklist, and halts follow-ups immediately on reply, bounce, objection, or opt-out.
