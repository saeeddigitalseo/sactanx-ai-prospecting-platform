import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import type {
  ActivityLog,
  BusinessResearchBrief,
  Campaign,
  DashboardMetrics,
  DataProvenanceMap,
  EmailComplianceChecks,
  EmailRecord,
  EmailVerificationDetail,
  Lead,
  Prototype,
  PrototypeDesignSystem,
  PrototypePageInfo,
  QualityCheckReport,
  SuppressionEntry,
  WebsiteDetectionStep,
} from '../types';

// Dynamically load Node 22 built-in sqlite so Next.js bundler treats it as external
// eslint-disable-next-line @typescript-eslint/no-require-imports
const { DatabaseSync } = require('node:sqlite') as {
  DatabaseSync: new (filename: string) => {
    exec: (sql: string) => void;
    prepare: (sql: string) => {
      run: (...params: unknown[]) => { changes: number };
      get: (...params: unknown[]) => Record<string, unknown> | undefined;
      all: (...params: unknown[]) => Record<string, unknown>[];
    };
  };
};

type SqliteDb = InstanceType<typeof DatabaseSync>;

const globalForDb = globalThis as unknown as { __sactanxDb?: SqliteDb };

export function getDataDir(): string {
  const dir = path.join(process.cwd(), 'data');
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
  return dir;
}

export function getGeneratedSitesDir(): string {
  const dir = path.join(process.cwd(), 'generated-sites');
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
  return dir;
}

export function getDb(): SqliteDb {
  if (globalForDb.__sactanxDb) return globalForDb.__sactanxDb;

  const dbPath = path.join(getDataDir(), 'sactanx.db');
  const db = new DatabaseSync(dbPath);
  db.exec('PRAGMA journal_mode = WAL;');
  db.exec('PRAGMA foreign_keys = ON;');

  db.exec(`
    CREATE TABLE IF NOT EXISTS campaigns (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      country TEXT NOT NULL,
      city TEXT NOT NULL,
      industry TEXT NOT NULL,
      business_category TEXT NOT NULL,
      target_leads INTEGER NOT NULL DEFAULT 50,
      preferred_service TEXT NOT NULL DEFAULT 'Website Design & Development',
      business_size TEXT NOT NULL DEFAULT 'SMB',
      sources_json TEXT NOT NULL DEFAULT '[]',
      status TEXT NOT NULL DEFAULT 'ACTIVE',
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS leads (
      id TEXT PRIMARY KEY,
      campaign_id TEXT REFERENCES campaigns(id) ON DELETE SET NULL,
      business_name TEXT NOT NULL,
      slug TEXT NOT NULL UNIQUE,
      owner_name TEXT,
      industry TEXT NOT NULL,
      business_category TEXT NOT NULL,
      country TEXT NOT NULL,
      city TEXT NOT NULL,
      area TEXT,
      address TEXT,
      phone TEXT,
      whatsapp_phone TEXT,
      gbp_url TEXT,
      linkedin_url TEXT,
      facebook_url TEXT,
      instagram_url TEXT,
      description TEXT,
      services_offered_json TEXT NOT NULL DEFAULT '[]',
      email TEXT,
      email_source TEXT,
      email_verification_status TEXT NOT NULL DEFAULT 'NOT_FOUND',
      email_verification_detail_json TEXT,
      website_url_found TEXT,
      website_status TEXT NOT NULL DEFAULT 'WEBSITE_STATUS_UNCLEAR',
      website_detection_log_json TEXT NOT NULL DEFAULT '[]',
      data_provenance_json TEXT NOT NULL DEFAULT '{}',
      recommended_service TEXT NOT NULL DEFAULT 'Website Design & Development',
      lead_score INTEGER NOT NULL DEFAULT 0,
      outreach_status TEXT NOT NULL DEFAULT 'DISCOVERED',
      research_brief_json TEXT,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS prototypes (
      id TEXT PRIMARY KEY,
      lead_id TEXT NOT NULL REFERENCES leads(id) ON DELETE CASCADE,
      slug TEXT NOT NULL UNIQUE,
      industry_theme TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'GENERATED',
      approval_status TEXT NOT NULL DEFAULT 'AWAITING_REVIEW',
      deployment_status TEXT NOT NULL DEFAULT 'LOCAL_PREVIEW',
      local_preview_url TEXT NOT NULL,
      staging_url TEXT,
      deployment_provider TEXT,
      pages_json TEXT NOT NULL DEFAULT '[]',
      design_system_json TEXT NOT NULL DEFAULT '{}',
      quality_check_status TEXT NOT NULL DEFAULT 'PENDING',
      quality_check_score INTEGER NOT NULL DEFAULT 0,
      quality_check_report_json TEXT,
      version INTEGER NOT NULL DEFAULT 1,
      generated_by TEXT NOT NULL DEFAULT 'sactanx-engine',
      generated_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS emails (
      id TEXT PRIMARY KEY,
      lead_id TEXT NOT NULL REFERENCES leads(id) ON DELETE CASCADE,
      prototype_id TEXT REFERENCES prototypes(id) ON DELETE SET NULL,
      sequence_step INTEGER NOT NULL DEFAULT 1,
      to_email TEXT,
      subject TEXT NOT NULL,
      body TEXT NOT NULL,
      preview_url TEXT NOT NULL,
      word_count INTEGER NOT NULL DEFAULT 0,
      compliance_checks_json TEXT NOT NULL DEFAULT '{}',
      approval_status TEXT NOT NULL DEFAULT 'AWAITING_APPROVAL',
      sending_status TEXT NOT NULL DEFAULT 'DRAFT',
      reply_status TEXT NOT NULL DEFAULT 'NONE',
      scheduled_for TEXT,
      sent_at TEXT,
      replied_at TEXT,
      delivery_log_json TEXT NOT NULL DEFAULT '{}',
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS suppression_list (
      id TEXT PRIMARY KEY,
      email TEXT NOT NULL UNIQUE,
      reason TEXT NOT NULL,
      source TEXT NOT NULL DEFAULT 'UNSUBSCRIBE',
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS activity_logs (
      id TEXT PRIMARY KEY,
      lead_id TEXT REFERENCES leads(id) ON DELETE CASCADE,
      event_type TEXT NOT NULL,
      message TEXT NOT NULL,
      metadata_json TEXT NOT NULL DEFAULT '{}',
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS demo_enquiries (
      id TEXT PRIMARY KEY,
      prototype_slug TEXT NOT NULL,
      visitor_name TEXT NOT NULL,
      visitor_contact TEXT NOT NULL,
      service_interest TEXT,
      message TEXT,
      created_at TEXT NOT NULL
    );
  `);

  globalForDb.__sactanxDb = db;
  return db;
}

export function newId(prefix: string): string {
  return `${prefix}_${crypto.randomBytes(6).toString('hex')}`;
}

export function slugify(input: string): string {
  return input
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48) || 'business';
}

export function ensureUniqueSlug(baseName: string, table: 'leads' | 'prototypes'): string {
  const db = getDb();
  const base = slugify(baseName);
  let candidate = base;
  let n = 2;
  while (db.prepare(`SELECT id FROM ${table} WHERE slug = ?`).get(candidate)) {
    candidate = `${base}-${n}`;
    n += 1;
  }
  return candidate;
}

function parseJson<T>(raw: unknown, fallback: T): T {
  if (typeof raw !== 'string' || !raw) return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export function mapCampaignRow(row: Record<string, unknown>): Campaign {
  return {
    id: String(row.id),
    name: String(row.name),
    country: String(row.country),
    city: String(row.city),
    industry: String(row.industry),
    businessCategory: String(row.business_category),
    targetLeads: Number(row.target_leads),
    preferredService: String(row.preferred_service),
    businessSize: String(row.business_size || 'SMB'),
    sources: parseJson<string[]>(row.sources_json, []),
    status: String(row.status) as Campaign['status'],
    createdAt: String(row.created_at),
    updatedAt: String(row.updated_at),
  };
}

export function mapLeadRow(row: Record<string, unknown>): Lead {
  return {
    id: String(row.id),
    campaignId: row.campaign_id ? String(row.campaign_id) : null,
    businessName: String(row.business_name),
    slug: String(row.slug),
    ownerName: row.owner_name ? String(row.owner_name) : null,
    industry: String(row.industry),
    businessCategory: String(row.business_category),
    country: String(row.country),
    city: String(row.city),
    area: row.area ? String(row.area) : null,
    address: row.address ? String(row.address) : null,
    phone: row.phone ? String(row.phone) : null,
    whatsappPhone: row.whatsapp_phone ? String(row.whatsapp_phone) : null,
    gbpUrl: row.gbp_url ? String(row.gbp_url) : null,
    linkedinUrl: row.linkedin_url ? String(row.linkedin_url) : null,
    facebookUrl: row.facebook_url ? String(row.facebook_url) : null,
    instagramUrl: row.instagram_url ? String(row.instagram_url) : null,
    description: row.description ? String(row.description) : null,
    servicesOffered: parseJson<string[]>(row.services_offered_json, []),
    email: row.email ? String(row.email) : null,
    emailSource: row.email_source ? String(row.email_source) : null,
    emailVerificationStatus: String(row.email_verification_status) as Lead['emailVerificationStatus'],
    emailVerificationDetail: parseJson<EmailVerificationDetail | null>(row.email_verification_detail_json, null),
    websiteUrlFound: row.website_url_found ? String(row.website_url_found) : null,
    websiteStatus: String(row.website_status) as Lead['websiteStatus'],
    websiteDetectionLog: parseJson<WebsiteDetectionStep[]>(row.website_detection_log_json, []),
    dataProvenance: parseJson<DataProvenanceMap>(row.data_provenance_json, {}),
    recommendedService: String(row.recommended_service),
    leadScore: Number(row.lead_score || 0),
    outreachStatus: String(row.outreach_status) as Lead['outreachStatus'],
    researchBrief: parseJson<BusinessResearchBrief | null>(row.research_brief_json, null),
    createdAt: String(row.created_at),
    updatedAt: String(row.updated_at),
  };
}

export function mapPrototypeRow(row: Record<string, unknown>): Prototype {
  return {
    id: String(row.id),
    leadId: String(row.lead_id),
    slug: String(row.slug),
    industryTheme: String(row.industry_theme),
    status: String(row.status) as Prototype['status'],
    approvalStatus: String(row.approval_status) as Prototype['approvalStatus'],
    deploymentStatus: String(row.deployment_status) as Prototype['deploymentStatus'],
    localPreviewUrl: String(row.local_preview_url),
    stagingUrl: row.staging_url ? String(row.staging_url) : null,
    deploymentProvider: row.deployment_provider ? String(row.deployment_provider) : null,
    pages: parseJson<PrototypePageInfo[]>(row.pages_json, []),
    designSystem: parseJson<PrototypeDesignSystem>(row.design_system_json, {} as PrototypeDesignSystem),
    qualityCheckStatus: String(row.quality_check_status) as Prototype['qualityCheckStatus'],
    qualityCheckScore: Number(row.quality_check_score || 0),
    qualityCheckReport: parseJson<QualityCheckReport | null>(row.quality_check_report_json, null),
    version: Number(row.version || 1),
    generatedBy: String(row.generated_by),
    generatedAt: String(row.generated_at),
    updatedAt: String(row.updated_at),
  };
}

export function mapEmailRow(row: Record<string, unknown>): EmailRecord {
  return {
    id: String(row.id),
    leadId: String(row.lead_id),
    prototypeId: row.prototype_id ? String(row.prototype_id) : null,
    sequenceStep: Number(row.sequence_step) as 1 | 2 | 3,
    toEmail: row.to_email ? String(row.to_email) : null,
    subject: String(row.subject),
    body: String(row.body),
    previewUrl: String(row.preview_url),
    wordCount: Number(row.word_count || 0),
    complianceChecks: parseJson<EmailComplianceChecks>(row.compliance_checks_json, {
      wordCountInRange: false,
      wordCount: 0,
      hasBusinessName: false,
      hasLocation: false,
      hasPreviewUrl: false,
      hasOptOutFooter: false,
      hasSenderIdentity: false,
      noFalseRequestClaim: true,
      recipientVerifiedValid: false,
      notSuppressed: true,
      allPassed: false,
      warnings: [],
    }),
    approvalStatus: String(row.approval_status) as EmailRecord['approvalStatus'],
    sendingStatus: String(row.sending_status) as EmailRecord['sendingStatus'],
    replyStatus: String(row.reply_status) as EmailRecord['replyStatus'],
    scheduledFor: row.scheduled_for ? String(row.scheduled_for) : null,
    sentAt: row.sent_at ? String(row.sent_at) : null,
    repliedAt: row.replied_at ? String(row.replied_at) : null,
    deliveryLog: parseJson<Record<string, unknown>>(row.delivery_log_json, {}),
    createdAt: String(row.created_at),
    updatedAt: String(row.updated_at),
  };
}

export function logActivity(leadId: string | null, eventType: string, message: string, metadata: Record<string, unknown> = {}) {
  const db = getDb();
  db.prepare(
    `INSERT INTO activity_logs (id, lead_id, event_type, message, metadata_json, created_at) VALUES (?, ?, ?, ?, ?, ?)`
  ).run(newId('act'), leadId, eventType, message, JSON.stringify(metadata), new Date().toISOString());
}

export function listActivityLogs(limit = 40): ActivityLog[] {
  const db = getDb();
  const rows = db.prepare(`SELECT * FROM activity_logs ORDER BY created_at DESC LIMIT ?`).all(limit);
  return rows.map((r) => ({
    id: String(r.id),
    leadId: r.lead_id ? String(r.lead_id) : null,
    eventType: String(r.event_type),
    message: String(r.message),
    metadata: parseJson<Record<string, unknown>>(r.metadata_json, {}),
    createdAt: String(r.created_at),
  }));
}

export function listCampaigns(): Campaign[] {
  const db = getDb();
  return db.prepare(`SELECT * FROM campaigns ORDER BY created_at DESC`).all().map(mapCampaignRow);
}

export function getCampaignById(id: string): Campaign | null {
  const db = getDb();
  const row = db.prepare(`SELECT * FROM campaigns WHERE id = ?`).get(id);
  return row ? mapCampaignRow(row) : null;
}

export function createCampaign(input: Omit<Campaign, 'id' | 'createdAt' | 'updatedAt' | 'status'> & { status?: Campaign['status'] }): Campaign {
  const db = getDb();
  const now = new Date().toISOString();
  const id = newId('cmp');
  db.prepare(`
    INSERT INTO campaigns (id, name, country, city, industry, business_category, target_leads, preferred_service, business_size, sources_json, status, created_at, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    id,
    input.name,
    input.country,
    input.city,
    input.industry,
    input.businessCategory,
    input.targetLeads,
    input.preferredService,
    input.businessSize || 'SMB',
    JSON.stringify(input.sources),
    input.status || 'ACTIVE',
    now,
    now
  );
  logActivity(null, 'CAMPAIGN_CREATED', `Created campaign "${input.name}" (${input.city}, ${input.country} — ${input.industry})`, { campaignId: id });
  return getCampaignById(id)!;
}

export function listLeads(): Lead[] {
  const db = getDb();
  return db.prepare(`SELECT * FROM leads ORDER BY lead_score DESC, created_at DESC`).all().map(mapLeadRow);
}

export function getLeadById(id: string): Lead | null {
  const db = getDb();
  const row = db.prepare(`SELECT * FROM leads WHERE id = ?`).get(id);
  return row ? mapLeadRow(row) : null;
}

export function getLeadBySlug(slug: string): Lead | null {
  const db = getDb();
  const row = db.prepare(`SELECT * FROM leads WHERE slug = ?`).get(slug);
  return row ? mapLeadRow(row) : null;
}

export function insertLead(input: Partial<Lead> & { businessName: string; industry: string; businessCategory: string; country: string; city: string }): Lead {
  const db = getDb();
  const now = new Date().toISOString();
  const id = input.id || newId('lead');
  const slug = input.slug || ensureUniqueSlug(input.businessName, 'leads');
  db.prepare(`
    INSERT INTO leads (
      id, campaign_id, business_name, slug, owner_name, industry, business_category,
      country, city, area, address, phone, whatsapp_phone,
      gbp_url, linkedin_url, facebook_url, instagram_url, description,
      services_offered_json, email, email_source, email_verification_status,
      email_verification_detail_json, website_url_found, website_status,
      website_detection_log_json, data_provenance_json, recommended_service,
      lead_score, outreach_status, research_brief_json, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    id,
    input.campaignId ?? null,
    input.businessName,
    slug,
    input.ownerName ?? null,
    input.industry,
    input.businessCategory,
    input.country,
    input.city,
    input.area ?? null,
    input.address ?? null,
    input.phone ?? null,
    input.whatsappPhone ?? null,
    input.gbpUrl ?? null,
    input.linkedinUrl ?? null,
    input.facebookUrl ?? null,
    input.instagramUrl ?? null,
    input.description ?? null,
    JSON.stringify(input.servicesOffered ?? []),
    input.email ?? null,
    input.emailSource ?? null,
    input.emailVerificationStatus ?? 'NOT_FOUND',
    input.emailVerificationDetail ? JSON.stringify(input.emailVerificationDetail) : null,
    input.websiteUrlFound ?? null,
    input.websiteStatus ?? 'WEBSITE_STATUS_UNCLEAR',
    JSON.stringify(input.websiteDetectionLog ?? []),
    JSON.stringify(input.dataProvenance ?? {}),
    input.recommendedService ?? 'Website Design & Development',
    input.leadScore ?? 0,
    input.outreachStatus ?? 'DISCOVERED',
    input.researchBrief ? JSON.stringify(input.researchBrief) : null,
    now,
    now
  );
  return getLeadById(id)!;
}

export function updateLead(id: string, patch: Partial<Lead>): Lead | null {
  const existing = getLeadById(id);
  if (!existing) return null;
  const merged = { ...existing, ...patch, updatedAt: new Date().toISOString() };
  const db = getDb();
  db.prepare(`
    UPDATE leads SET
      campaign_id = ?, business_name = ?, owner_name = ?, industry = ?, business_category = ?,
      country = ?, city = ?, area = ?, address = ?, phone = ?, whatsapp_phone = ?,
      gbp_url = ?, linkedin_url = ?, facebook_url = ?, instagram_url = ?, description = ?,
      services_offered_json = ?, email = ?, email_source = ?, email_verification_status = ?,
      email_verification_detail_json = ?, website_url_found = ?, website_status = ?,
      website_detection_log_json = ?, data_provenance_json = ?, recommended_service = ?,
      lead_score = ?, outreach_status = ?, research_brief_json = ?, updated_at = ?
    WHERE id = ?
  `).run(
    merged.campaignId,
    merged.businessName,
    merged.ownerName,
    merged.industry,
    merged.businessCategory,
    merged.country,
    merged.city,
    merged.area,
    merged.address,
    merged.phone,
    merged.whatsappPhone,
    merged.gbpUrl,
    merged.linkedinUrl,
    merged.facebookUrl,
    merged.instagramUrl,
    merged.description,
    JSON.stringify(merged.servicesOffered),
    merged.email,
    merged.emailSource,
    merged.emailVerificationStatus,
    merged.emailVerificationDetail ? JSON.stringify(merged.emailVerificationDetail) : null,
    merged.websiteUrlFound,
    merged.websiteStatus,
    JSON.stringify(merged.websiteDetectionLog),
    JSON.stringify(merged.dataProvenance),
    merged.recommendedService,
    merged.leadScore,
    merged.outreachStatus,
    merged.researchBrief ? JSON.stringify(merged.researchBrief) : null,
    merged.updatedAt,
    id
  );
  return getLeadById(id);
}

export function listPrototypes(): Prototype[] {
  const db = getDb();
  return db.prepare(`SELECT * FROM prototypes ORDER BY updated_at DESC`).all().map(mapPrototypeRow);
}

export function getPrototypeByLeadId(leadId: string): Prototype | null {
  const db = getDb();
  const row = db.prepare(`SELECT * FROM prototypes WHERE lead_id = ?`).get(leadId);
  return row ? mapPrototypeRow(row) : null;
}

export function getPrototypeBySlug(slug: string): Prototype | null {
  const db = getDb();
  const row = db.prepare(`SELECT * FROM prototypes WHERE slug = ?`).get(slug);
  return row ? mapPrototypeRow(row) : null;
}

export function getPrototypeById(id: string): Prototype | null {
  const db = getDb();
  const row = db.prepare(`SELECT * FROM prototypes WHERE id = ?`).get(id);
  return row ? mapPrototypeRow(row) : null;
}

export function upsertPrototype(input: Omit<Prototype, 'id' | 'generatedAt' | 'updatedAt'> & { id?: string }): Prototype {
  const db = getDb();
  const now = new Date().toISOString();
  const existing = getPrototypeByLeadId(input.leadId);
  if (existing) {
    db.prepare(`
      UPDATE prototypes SET
        slug = ?, industry_theme = ?, status = ?, approval_status = ?, deployment_status = ?,
        local_preview_url = ?, staging_url = ?, deployment_provider = ?, pages_json = ?,
        design_system_json = ?, quality_check_status = ?, quality_check_score = ?,
        quality_check_report_json = ?, version = ?, generated_by = ?, updated_at = ?
      WHERE id = ?
    `).run(
      input.slug,
      input.industryTheme,
      input.status,
      input.approvalStatus,
      input.deploymentStatus,
      input.localPreviewUrl,
      input.stagingUrl,
      input.deploymentProvider,
      JSON.stringify(input.pages),
      JSON.stringify(input.designSystem),
      input.qualityCheckStatus,
      input.qualityCheckScore,
      input.qualityCheckReport ? JSON.stringify(input.qualityCheckReport) : null,
      input.version,
      input.generatedBy,
      now,
      existing.id
    );
    return getPrototypeById(existing.id)!;
  }

  const id = input.id || newId('proto');
  db.prepare(`
    INSERT INTO prototypes (
      id, lead_id, slug, industry_theme, status, approval_status, deployment_status,
      local_preview_url, staging_url, deployment_provider, pages_json, design_system_json,
      quality_check_status, quality_check_score, quality_check_report_json, version,
      generated_by, generated_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    id,
    input.leadId,
    input.slug,
    input.industryTheme,
    input.status,
    input.approvalStatus,
    input.deploymentStatus,
    input.localPreviewUrl,
    input.stagingUrl,
    input.deploymentProvider,
    JSON.stringify(input.pages),
    JSON.stringify(input.designSystem),
    input.qualityCheckStatus,
    input.qualityCheckScore,
    input.qualityCheckReport ? JSON.stringify(input.qualityCheckReport) : null,
    input.version,
    input.generatedBy,
    now,
    now
  );
  return getPrototypeById(id)!;
}

export function listEmails(): EmailRecord[] {
  const db = getDb();
  return db.prepare(`SELECT * FROM emails ORDER BY created_at DESC`).all().map(mapEmailRow);
}

export function getEmailById(id: string): EmailRecord | null {
  const db = getDb();
  const row = db.prepare(`SELECT * FROM emails WHERE id = ?`).get(id);
  return row ? mapEmailRow(row) : null;
}

export function listEmailsByLeadId(leadId: string): EmailRecord[] {
  const db = getDb();
  return db.prepare(`SELECT * FROM emails WHERE lead_id = ? ORDER BY sequence_step ASC, created_at ASC`).all(leadId).map(mapEmailRow);
}

export function upsertEmail(input: Omit<EmailRecord, 'id' | 'createdAt' | 'updatedAt'> & { id?: string }): EmailRecord {
  const db = getDb();
  const now = new Date().toISOString();
  if (input.id) {
    const existing = getEmailById(input.id);
    if (existing) {
      db.prepare(`
        UPDATE emails SET
          prototype_id = ?, sequence_step = ?, to_email = ?, subject = ?, body = ?,
          preview_url = ?, word_count = ?, compliance_checks_json = ?, approval_status = ?,
          sending_status = ?, reply_status = ?, scheduled_for = ?, sent_at = ?, replied_at = ?,
          delivery_log_json = ?, updated_at = ?
        WHERE id = ?
      `).run(
        input.prototypeId,
        input.sequenceStep,
        input.toEmail,
        input.subject,
        input.body,
        input.previewUrl,
        input.wordCount,
        JSON.stringify(input.complianceChecks),
        input.approvalStatus,
        input.sendingStatus,
        input.replyStatus,
        input.scheduledFor,
        input.sentAt,
        input.repliedAt,
        JSON.stringify(input.deliveryLog),
        now,
        existing.id
      );
      return getEmailById(existing.id)!;
    }
  }

  const id = input.id || newId('eml');
  db.prepare(`
    INSERT INTO emails (
      id, lead_id, prototype_id, sequence_step, to_email, subject, body, preview_url,
      word_count, compliance_checks_json, approval_status, sending_status, reply_status,
      scheduled_for, sent_at, replied_at, delivery_log_json, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    id,
    input.leadId,
    input.prototypeId,
    input.sequenceStep,
    input.toEmail,
    input.subject,
    input.body,
    input.previewUrl,
    input.wordCount,
    JSON.stringify(input.complianceChecks),
    input.approvalStatus,
    input.sendingStatus,
    input.replyStatus,
    input.scheduledFor,
    input.sentAt,
    input.repliedAt,
    JSON.stringify(input.deliveryLog),
    now,
    now
  );
  return getEmailById(id)!;
}

export function isSuppressed(email: string | null | undefined): boolean {
  if (!email) return false;
  const db = getDb();
  const normalized = email.trim().toLowerCase();
  const row = db.prepare(`SELECT id FROM suppression_list WHERE lower(email) = ?`).get(normalized);
  return Boolean(row);
}

export function addToSuppressionList(email: string, reason: string, source = 'UNSUBSCRIBE'): SuppressionEntry {
  const db = getDb();
  const normalized = email.trim().toLowerCase();
  const existing = db.prepare(`SELECT * FROM suppression_list WHERE lower(email) = ?`).get(normalized);
  if (existing) {
    return {
      id: String(existing.id),
      email: String(existing.email),
      reason: String(existing.reason),
      source: String(existing.source),
      createdAt: String(existing.created_at),
    };
  }
  const id = newId('sup');
  const now = new Date().toISOString();
  db.prepare(`INSERT INTO suppression_list (id, email, reason, source, created_at) VALUES (?, ?, ?, ?, ?)`).run(
    id,
    normalized,
    reason,
    source,
    now
  );
  // Immediately cancel any scheduled or draft emails for this address
  db.prepare(
    `UPDATE emails SET sending_status = 'BLOCKED_SUPPRESSED', updated_at = ? WHERE lower(to_email) = ? AND sending_status IN ('DRAFT', 'QUEUED')`
  ).run(now, normalized);
  db.prepare(`UPDATE leads SET outreach_status = 'UNSUBSCRIBED', updated_at = ? WHERE lower(email) = ?`).run(now, normalized);
  logActivity(null, 'SUPPRESSION_ADDED', `Added ${normalized} to suppression list (${reason})`, { email: normalized, source });
  return { id, email: normalized, reason, source, createdAt: now };
}

export function listSuppressionEntries(): SuppressionEntry[] {
  const db = getDb();
  return db
    .prepare(`SELECT * FROM suppression_list ORDER BY created_at DESC`)
    .all()
    .map((r) => ({
      id: String(r.id),
      email: String(r.email),
      reason: String(r.reason),
      source: String(r.source),
      createdAt: String(r.created_at),
    }));
}

export function removeFromSuppressionList(id: string): boolean {
  const db = getDb();
  const res = db.prepare(`DELETE FROM suppression_list WHERE id = ?`).run(id);
  return res.changes > 0;
}

export function recordDemoEnquiry(slug: string, name: string, contact: string, serviceInterest: string, message: string) {
  const db = getDb();
  const id = newId('enq');
  const now = new Date().toISOString();
  db.prepare(
    `INSERT INTO demo_enquiries (id, prototype_slug, visitor_name, visitor_contact, service_interest, message, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)`
  ).run(id, slug, name, contact, serviceInterest, message, now);
  return { id, slug, name, contact, serviceInterest, message, createdAt: now };
}

export function getDashboardMetrics(): DashboardMetrics {
  const leads = listLeads();
  const prototypes = listPrototypes();
  const emails = listEmails();

  const initialAndFollowUpsSent = emails.filter(
    (e) => e.sendingStatus === 'SENT_LIVE' || e.sendingStatus === 'SENT_SAFE_PREVIEW'
  );
  const repliedEmails = emails.filter((e) => e.replyStatus !== 'NONE' && e.replyStatus !== 'UNSUBSCRIBED');

  return {
    totalBusinessesDiscovered: leads.length,
    businessesWithoutWebsites: leads.filter((l) => l.websiteStatus === 'NO_WEBSITE_FOUND').length,
    businessesWithWebsites: leads.filter(
      (l) => l.websiteStatus === 'WEBSITE_EXISTS' || l.websiteStatus === 'WEBSITE_OUTDATED' || l.websiteStatus === 'WEBSITE_BROKEN'
    ).length,
    qualifiedProspects: leads.filter(
      (l) => l.websiteStatus === 'NO_WEBSITE_FOUND' && l.outreachStatus !== 'REJECTED' && l.outreachStatus !== 'DISQUALIFIED'
    ).length,
    emailsDiscovered: leads.filter((l) => Boolean(l.email)).length,
    verifiedEmails: leads.filter((l) => l.emailVerificationStatus === 'VALID').length,
    websitesGenerated: prototypes.filter((p) => p.status === 'GENERATED').length,
    websitesAwaitingReview: prototypes.filter((p) => p.approvalStatus === 'AWAITING_REVIEW').length,
    websitesDeployed: prototypes.filter((p) => p.deploymentStatus === 'DEPLOYED_STAGING' || p.deploymentStatus === 'LOCAL_PREVIEW').length,
    emailsAwaitingApproval: emails.filter((e) => e.sequenceStep === 1 && e.approvalStatus === 'AWAITING_APPROVAL').length,
    emailsSent: initialAndFollowUpsSent.length,
    repliesReceived: repliedEmails.length,
    interestedProspects: leads.filter((l) => ['INTERESTED', 'MEETING_BOOKED', 'CONVERTED'].includes(l.outreachStatus)).length,
    meetingsBooked: leads.filter((l) => ['MEETING_BOOKED', 'CONVERTED'].includes(l.outreachStatus)).length,
    convertedClients: leads.filter((l) => l.outreachStatus === 'CONVERTED').length,
  };
}
