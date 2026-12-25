# SactanX — AI Prospecting, Website Generation & Personalized Outreach Platform

Full-stack AI-powered B2B prospecting, multi-step website detection, grounded business research, custom industry website prototype generation, and human-approved cold email outreach platform built for **SactanX Digital Agency** — configured for **European target markets** (UK, Germany, Italy, Netherlands, Spain, France, Ireland, Switzerland, and more).

## Quick Start (Windows PowerShell)

```powershell
# Copy environment template and configure desired API keys
Copy-Item .env.example .env.local

# Start the platform (ensures portable Node.js 22 is on PATH)
.\start-sactanx.ps1
```

Open **http://localhost:3000** in your browser.

To run the automated Phase 11 five-business end-to-end verification suite:

```powershell
$env:PATH = "$env:LOCALAPPDATA\nodejs;$env:PATH"
npm.cmd run test:e2e
```

## Core Architecture & Modules

See [ARCHITECTURE.md](./ARCHITECTURE.md) for the complete system diagram and environment audit.

- `src/lib/discovery/` — Multi-source lead discovery (Google Places API New, OpenStreetMap Overpass/Nominatim live directory, Yelp Fusion, Bing Local, plus Phase 11 5-Business Verification Suite) with deduplication & per-field provenance.
- `src/lib/detection/` — 6-step Website Detection Engine separating social profiles from standalone domains, verifying HTTP/TLS/mobile readiness, and strictly gating prototype generation to `NO_WEBSITE_FOUND` businesses.
- `src/lib/contacts/` — Legitimate email discovery (Hunter.io, Apollo.io) + live DNS MX / RFC syntax / ZeroBounce / NeverBounce / Bouncer verification + suppression checks + transparent lead scoring.
- `src/lib/research/` — AI Business Research Engine (Gemini API + grounded SactanX Industry Research Synthesizer) with strict zero-fabrication rules.
- `src/lib/generator/` — Multi-page industry-distinct static website generator (Real Estate 7-page, Restaurant 6-page, Dental Clinic 6-page, Automotive 6-page, Legal/Tax 6-page, General 6-page) + automated Quality Audit engine.
- `src/lib/deployment/` — Local isolated staging server (`/preview/<slug>/`), inline HTML/CSS code editor, ZIP bundle export, and human-approval-gated Netlify / Vercel staging deployment.
- `src/lib/outreach/` — 60–110 word personalized cold email composer, compliance linter, mandatory Human Approval Gate (`APPROVE & SEND`, `EDIT EMAIL`, `EDIT WEBSITE`, `REGENERATE WEBSITE`, `REJECT LEAD`), 4-business-day & 7-business-day follow-up automation, and HMAC-signed one-click `/unsubscribe` suppression.
- `supabase/migrations/001_initial_schema.sql` — Production PostgreSQL/Supabase migration mirroring the local embedded Node 22 SQLite database (`data/sactanx.db`).
