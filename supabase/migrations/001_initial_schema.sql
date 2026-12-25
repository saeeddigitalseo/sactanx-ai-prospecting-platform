-- SactanX Platform — Production PostgreSQL / Supabase Schema
-- Mirrors the local SQLite schema in src/lib/db/schema.ts for seamless SaaS scaling.

create extension if not exists "pgcrypto";

create table if not exists campaigns (
  id text primary key,
  name text not null,
  country text not null,
  city text not null,
  industry text not null,
  business_category text not null,
  target_leads integer not null default 50,
  preferred_service text not null default 'Website Design & Development',
  business_size text default 'SMB',
  sources_json text not null default '[]',
  status text not null default 'ACTIVE',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists leads (
  id text primary key,
  campaign_id text references campaigns(id) on delete set null,
  business_name text not null,
  slug text not null unique,
  owner_name text,
  industry text not null,
  business_category text not null,
  country text not null,
  city text not null,
  area text,
  address text,
  phone text,
  whatsapp_phone text,
  gbp_url text,
  linkedin_url text,
  facebook_url text,
  instagram_url text,
  description text,
  services_offered_json text not null default '[]',
  email text,
  email_source text,
  email_verification_status text not null default 'NOT_FOUND',
  email_verification_detail_json text not null default '{}',
  website_url_found text,
  website_status text not null default 'WEBSITE_STATUS_UNCLEAR',
  website_detection_log_json text not null default '[]',
  data_provenance_json text not null default '{}',
  recommended_service text not null default 'Website Design & Development',
  lead_score integer not null default 0,
  outreach_status text not null default 'DISCOVERED',
  research_brief_json text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists prototypes (
  id text primary key,
  lead_id text not null references leads(id) on delete cascade,
  slug text not null unique,
  industry_theme text not null,
  status text not null default 'GENERATED',
  approval_status text not null default 'AWAITING_REVIEW',
  deployment_status text not null default 'LOCAL_PREVIEW',
  local_preview_url text not null,
  staging_url text,
  deployment_provider text,
  pages_json text not null default '[]',
  design_system_json text not null default '{}',
  quality_check_status text not null default 'PENDING',
  quality_check_score integer not null default 0,
  quality_check_report_json text not null default '{}',
  version integer not null default 1,
  generated_by text not null default 'sactanx-engine',
  generated_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists emails (
  id text primary key,
  lead_id text not null references leads(id) on delete cascade,
  prototype_id text references prototypes(id) on delete set null,
  sequence_step integer not null default 1,
  to_email text,
  subject text not null,
  body text not null,
  preview_url text not null,
  word_count integer not null default 0,
  compliance_checks_json text not null default '{}',
  approval_status text not null default 'AWAITING_APPROVAL',
  sending_status text not null default 'DRAFT',
  reply_status text not null default 'NONE',
  scheduled_for timestamptz,
  sent_at timestamptz,
  replied_at timestamptz,
  delivery_log_json text not null default '{}',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists suppression_list (
  id text primary key,
  email text not null unique,
  reason text not null,
  source text not null default 'UNSUBSCRIBE',
  created_at timestamptz not null default now()
);

create table if not exists activity_logs (
  id text primary key,
  lead_id text references leads(id) on delete cascade,
  event_type text not null,
  message text not null,
  metadata_json text not null default '{}',
  created_at timestamptz not null default now()
);

create index if not exists idx_leads_campaign on leads(campaign_id);
create index if not exists idx_leads_website_status on leads(website_status);
create index if not exists idx_leads_outreach_status on leads(outreach_status);
create index if not exists idx_prototypes_lead on prototypes(lead_id);
create index if not exists idx_emails_lead on emails(lead_id);
create index if not exists idx_emails_approval on emails(approval_status);
