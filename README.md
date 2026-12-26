# SactanX — AI Prospecting, Website Generation & Personalized Outreach Platform

Full-stack AI-powered B2B prospecting, multi-step website detection, grounded business research, visually distinct multi-page website prototype generation, and human-approved cold email outreach platform built for **SactanX Digital Agency** — configured out of the box for **Pakistan (Rawalpindi, Islamabad, Lahore, Karachi)** and **global target markets**.

## Quick Start (Windows PowerShell)

```powershell
# Copy environment template and configure desired API keys
Copy-Item .env.example .env.local

# Start the platform (ensures portable Node.js 22 is on PATH)
.\start-sactanx.ps1
```

Open **http://localhost:3000** in your browser.

To run the automated five-business end-to-end verification suite or the 100-business European Real Estate campaign:

```powershell
$env:PATH = "$env:LOCALAPPDATA\nodejs;$env:PATH"
npm.cmd run test:e2e
npm.cmd run campaign:eu-realestate100
```

## Core Architecture & Modules

See [ARCHITECTURE.md](./ARCHITECTURE.md) for the complete system diagram and environment audit.

- `src/lib/discovery/` — Multi-source lead discovery (Google Places API New, OpenStreetMap Overpass/Nominatim live directory, Yelp Fusion, Bing Places, Manual public directory entry via `POST /api/leads/manual`, plus the Phase 11 5-Business Verification Suite anchored on **Aamir Awan Real Estate, Bahria Safari Valley, Rawalpindi**) with deduplication & per-field provenance.
- `src/lib/detection/` — 6-step Website Detection Engine separating social profiles & Pakistani/international directory portals (`zameen.com`, `graana.com`, `olx.com.pk`, `marham.pk`, `rightmove.co.uk`, `facebook.com`, etc.) from standalone domains, checking parked domains + HTTP/TLS/mobile readiness, and strictly gating prototype generation to `NO_WEBSITE_FOUND` businesses.
- `src/lib/contacts/` — Legitimate email discovery (Hunter.io, Apollo.io) + live DNS MX / RFC syntax / ZeroBounce / NeverBounce / Bouncer verification + suppression checks + transparent lead scoring.
- `src/lib/research/` — AI Business Research Engine (Gemini API + grounded SactanX Industry Research Synthesizer) with strict zero-fabrication rules.
- `src/lib/generator/` — Visually distinct multi-page static website generator with unique industry layouts (`editorial` Real Estate 7-page, `split` hospitality Restaurant 6-page, `clinical` Dental Clinic 6-page, `industrial` Automotive 6-page, `classic` Legal/Tax 6-page, plus General 6-page), regional terminology (PKR/Marla/Kanal for Pakistan; GBP/EUR/USD globally), offline SVG image fallback, and automated Quality Audit engine.
- `src/lib/deployment/` — Local isolated staging server (`/preview/<slug>/`), inline HTML/CSS code editor, ZIP bundle export, and human-approval-gated Netlify & Vercel staging deployment (with automatic draft email URL sync).
- `src/lib/outreach/` — 60–110 word personalized cold email composer, compliance linter, mandatory Human Approval Gate (`APPROVE & SEND`, `EDIT EMAIL`, `EDIT WEBSITE`, `REGENERATE WEBSITE`, `REJECT LEAD`), automated 4-business-day & 7-business-day follow-up processor (`POST /api/outreach/process-followups`), and HMAC-signed one-click `/unsubscribe` suppression.
- `supabase/migrations/001_initial_schema.sql` — Production PostgreSQL/Supabase migration mirroring the local embedded Node 22 SQLite database (`data/sactanx.db`).
