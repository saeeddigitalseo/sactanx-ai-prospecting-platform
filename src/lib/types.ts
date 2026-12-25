export const SACTANX_SERVICES = [
  'Website Design & Development',
  'WordPress Development',
  'SEO',
  'Local SEO',
  'Google Business Profile Optimization',
  'Technical SEO',
  'On-Page SEO',
  'PPC / Paid Advertising',
  'Digital Marketing',
  'Graphic Design',
  'UI/UX Design',
  'AI Solutions',
  'Business Automation',
  'Custom Web Solutions',
] as const;

export type SactanXService = (typeof SACTANX_SERVICES)[number];

export type WebsiteStatus =
  | 'NO_WEBSITE_FOUND'
  | 'WEBSITE_EXISTS'
  | 'WEBSITE_BROKEN'
  | 'WEBSITE_OUTDATED'
  | 'WEBSITE_STATUS_UNCLEAR';

export type EmailVerificationStatus =
  | 'VALID'
  | 'INVALID'
  | 'ACCEPT_ALL'
  | 'UNKNOWN'
  | 'NOT_FOUND';

export type OutreachStatus =
  | 'DISCOVERED'
  | 'RESEARCHED'
  | 'QUALIFIED'
  | 'DISQUALIFIED'
  | 'PROTOTYPE_GENERATED'
  | 'AWAITING_APPROVAL'
  | 'APPROVED'
  | 'EMAIL_SENT'
  | 'FOLLOW_UP_1_SENT'
  | 'FOLLOW_UP_2_SENT'
  | 'REPLIED'
  | 'INTERESTED'
  | 'MEETING_BOOKED'
  | 'CONVERTED'
  | 'REJECTED'
  | 'UNSUBSCRIBED';

export type PrototypeApprovalStatus = 'AWAITING_REVIEW' | 'APPROVED' | 'CHANGES_REQUESTED' | 'REJECTED';
export type DeploymentStatus = 'LOCAL_PREVIEW' | 'DEPLOY_APPROVED' | 'DEPLOYED_STAGING' | 'DEPLOY_FAILED';
export type EmailApprovalStatus = 'AWAITING_APPROVAL' | 'APPROVED' | 'REJECTED';
export type EmailSendingStatus = 'DRAFT' | 'QUEUED' | 'SENT_LIVE' | 'SENT_SAFE_PREVIEW' | 'CANCELLED' | 'FAILED' | 'BLOCKED_SUPPRESSED';
export type ReplyStatus = 'NONE' | 'REPLIED' | 'INTERESTED' | 'MEETING_BOOKED' | 'CONVERTED' | 'OBJECTED' | 'UNSUBSCRIBED';

export interface DataProvenanceEntry {
  source: string;
  collectedAt: string;
  verified: boolean;
  notes?: string;
}

export type DataProvenanceMap = Record<string, DataProvenanceEntry>;

export interface WebsiteDetectionStep {
  step: number;
  name: string;
  queryOrTarget: string;
  source: string;
  outcome: 'FOUND_OFFICIAL' | 'FOUND_SOCIAL_ONLY' | 'NO_MATCH' | 'HTTP_ERROR' | 'OUTDATED_DETECTED' | 'API_UNCONFIGURED';
  candidateUrl?: string;
  httpStatus?: number;
  details: string;
  checkedAt: string;
}

export interface EmailVerificationDetail {
  provider: string;
  status: EmailVerificationStatus;
  syntaxValid: boolean;
  mxRecordsFound: boolean;
  mxHosts: string[];
  disposable: boolean;
  roleAccount: boolean;
  suppressed: boolean;
  reason: string;
  checkedAt: string;
}

export interface SitemapPagePlan {
  slug: string;
  filename: string;
  title: string;
  navLabel: string;
  purpose: string;
  sections: string[];
}

export interface BusinessResearchBrief {
  businessSummary: string;
  industryArchetype: 'real_estate' | 'restaurant' | 'dental' | 'automotive' | 'legal_advisory' | 'wellness_fitness' | 'general_service';
  targetAudience: string[];
  geographicalMarket: string;
  inferredServices: Array<{ name: string; description: string; isPlaceholder: boolean }>;
  brandIdentityDirection: {
    positioning: string;
    toneOfVoice: string;
    paletteRationale: string;
    visualStyle: string;
  };
  competitorContext: string[];
  websiteImpactPoints: string[];
  recommendedFeatures: string[];
  recommendedSitemap: SitemapPagePlan[];
  verifiedFactsUsed: string[];
  explicitPlaceholders: string[];
  generatedBy: 'gemini-ai' | 'sactanx-research-synthesizer';
  researchedAt: string;
}

export interface Campaign {
  id: string;
  name: string;
  country: string;
  city: string;
  industry: string;
  businessCategory: string;
  targetLeads: number;
  preferredService: string;
  businessSize: string;
  sources: string[];
  status: 'ACTIVE' | 'COMPLETED' | 'PAUSED';
  createdAt: string;
  updatedAt: string;
}

export interface Lead {
  id: string;
  campaignId: string | null;
  businessName: string;
  slug: string;
  ownerName: string | null;
  industry: string;
  businessCategory: string;
  country: string;
  city: string;
  area: string | null;
  address: string | null;
  phone: string | null;
  whatsappPhone: string | null;
  gbpUrl: string | null;
  linkedinUrl: string | null;
  facebookUrl: string | null;
  instagramUrl: string | null;
  description: string | null;
  servicesOffered: string[];
  email: string | null;
  emailSource: string | null;
  emailVerificationStatus: EmailVerificationStatus;
  emailVerificationDetail: EmailVerificationDetail | null;
  websiteUrlFound: string | null;
  websiteStatus: WebsiteStatus;
  websiteDetectionLog: WebsiteDetectionStep[];
  dataProvenance: DataProvenanceMap;
  recommendedService: string;
  leadScore: number;
  outreachStatus: OutreachStatus;
  researchBrief: BusinessResearchBrief | null;
  createdAt: string;
  updatedAt: string;
}

export interface PrototypeDesignSystem {
  archetype: string;
  paletteName: string;
  bgPrimary: string;
  bgSecondary: string;
  surface: string;
  inkPrimary: string;
  inkMuted: string;
  accent: string;
  accentContrast: string;
  border: string;
  displayFont: string;
  bodyFont: string;
}

export interface QualityCheckItem {
  id: string;
  label: string;
  passed: boolean;
  severity: 'critical' | 'warning' | 'info';
  detail: string;
}

export interface QualityCheckReport {
  passed: boolean;
  score: number;
  totalPages: number;
  totalLinksChecked: number;
  brokenLinks: string[];
  checks: QualityCheckItem[];
  checkedAt: string;
}

export interface PrototypePageInfo {
  filename: string;
  title: string;
  navLabel: string;
  metaDescription: string;
  path: string;
}

export interface Prototype {
  id: string;
  leadId: string;
  slug: string;
  industryTheme: string;
  status: 'GENERATING' | 'GENERATED' | 'FAILED';
  approvalStatus: PrototypeApprovalStatus;
  deploymentStatus: DeploymentStatus;
  localPreviewUrl: string;
  stagingUrl: string | null;
  deploymentProvider: string | null;
  pages: PrototypePageInfo[];
  designSystem: PrototypeDesignSystem;
  qualityCheckStatus: 'PENDING' | 'PASSED' | 'NEEDS_FIX';
  qualityCheckScore: number;
  qualityCheckReport: QualityCheckReport | null;
  version: number;
  generatedBy: string;
  generatedAt: string;
  updatedAt: string;
}

export interface EmailComplianceChecks {
  wordCountInRange: boolean;
  wordCount: number;
  hasBusinessName: boolean;
  hasLocation: boolean;
  hasPreviewUrl: boolean;
  hasOptOutFooter: boolean;
  hasSenderIdentity: boolean;
  noFalseRequestClaim: boolean;
  recipientVerifiedValid: boolean;
  notSuppressed: boolean;
  allPassed: boolean;
  warnings: string[];
}

export interface EmailRecord {
  id: string;
  leadId: string;
  prototypeId: string | null;
  sequenceStep: 1 | 2 | 3; // 1 = Initial, 2 = Follow-Up 1 (+4 bus days), 3 = Follow-Up 2 (+7 bus days)
  toEmail: string | null;
  subject: string;
  body: string;
  previewUrl: string;
  wordCount: number;
  complianceChecks: EmailComplianceChecks;
  approvalStatus: EmailApprovalStatus;
  sendingStatus: EmailSendingStatus;
  replyStatus: ReplyStatus;
  scheduledFor: string | null;
  sentAt: string | null;
  repliedAt: string | null;
  deliveryLog: Record<string, unknown>;
  createdAt: string;
  updatedAt: string;
}

export interface SuppressionEntry {
  id: string;
  email: string;
  reason: string;
  source: string;
  createdAt: string;
}

export interface ActivityLog {
  id: string;
  leadId: string | null;
  eventType: string;
  message: string;
  metadata: Record<string, unknown>;
  createdAt: string;
}

export interface DashboardMetrics {
  totalBusinessesDiscovered: number;
  businessesWithoutWebsites: number;
  businessesWithWebsites: number;
  qualifiedProspects: number;
  emailsDiscovered: number;
  verifiedEmails: number;
  websitesGenerated: number;
  websitesAwaitingReview: number;
  websitesDeployed: number;
  emailsAwaitingApproval: number;
  emailsSent: number;
  repliesReceived: number;
  interestedProspects: number;
  meetingsBooked: number;
  convertedClients: number;
}

export interface IntegrationStatus {
  id: string;
  name: string;
  category: 'AI' | 'Discovery' | 'Detection' | 'Contacts' | 'Verification' | 'Deployment' | 'Outreach' | 'Database';
  envVars: string[];
  configured: boolean;
  mode: 'live' | 'fallback_active' | 'not_configured';
  description: string;
}
