'use client';

import { useCallback, useEffect, useState } from 'react';
import {
  Compass,
  Database,
  Globe,
  LayoutDashboard,
  Loader2,
  Mail,
  RefreshCw,
  ShieldCheck,
  Sliders,
} from 'lucide-react';
import type {
  ActivityLog,
  Campaign,
  DashboardMetrics,
  EmailRecord,
  IntegrationStatus,
  Lead,
  Prototype,
  SuppressionEntry,
} from '@/lib/types';
import { ApprovalWorkbenchView } from './ApprovalWorkbenchView';
import { DiscoveryView } from './DiscoveryView';
import { EmailCampaignsView } from './EmailCampaignsView';
import { IntegrationsComplianceView } from './IntegrationsComplianceView';
import { LeadsCrmView } from './LeadsCrmView';
import { OverviewView } from './OverviewView';
import { PrototypeManagerView } from './PrototypeManagerView';

interface DashboardPayload {
  metrics: DashboardMetrics;
  campaigns: Campaign[];
  leads: Lead[];
  prototypes: Prototype[];
  emails: EmailRecord[];
  suppressionList: SuppressionEntry[];
  activityLogs: ActivityLog[];
  integrations: IntegrationStatus[];
}

const EMPTY_METRICS: DashboardMetrics = {
  totalBusinessesDiscovered: 0,
  businessesWithoutWebsites: 0,
  businessesWithWebsites: 0,
  qualifiedProspects: 0,
  emailsDiscovered: 0,
  verifiedEmails: 0,
  websitesGenerated: 0,
  websitesAwaitingReview: 0,
  websitesDeployed: 0,
  emailsAwaitingApproval: 0,
  emailsSent: 0,
  repliesReceived: 0,
  interestedProspects: 0,
  meetingsBooked: 0,
  convertedClients: 0,
};

export function SactanXApp() {
  const [activeTab, setActiveTab] = useState<string>('overview');
  const [data, setData] = useState<DashboardPayload>({
    metrics: EMPTY_METRICS,
    campaigns: [],
    leads: [],
    prototypes: [],
    emails: [],
    suppressionList: [],
    activityLogs: [],
    integrations: [],
  });
  const [loading, setLoading] = useState(true);
  const [toast, setToast] = useState<string | null>(null);
  const [runningSampleSuite, setRunningSampleSuite] = useState(false);
  const [inspectProtoSlug, setInspectProtoSlug] = useState<string | null>(null);
  const [inspectOpenEditor, setInspectOpenEditor] = useState(false);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    setTimeout(() => {
      setToast((prev) => (prev === msg ? null : prev));
    }, 5500);
  }, []);

  const fetchDashboard = useCallback(
    async (toastMessage?: string) => {
      try {
        const res = await fetch('/api/dashboard', { cache: 'no-store' });
        if (res.ok) {
          const payload = (await res.json()) as DashboardPayload;
          setData(payload);
        }
        if (toastMessage) showToast(toastMessage);
      } finally {
        setLoading(false);
      }
    },
    [showToast]
  );

  useEffect(() => {
    void fetchDashboard();
  }, [fetchDashboard]);

  async function handleRunFiveBusinessTest() {
    setRunningSampleSuite(true);
    try {
      const res = await fetch('/api/campaigns/discover', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          campaignName: 'Rawalpindi & Islamabad — Five-Business Multi-Industry Verification',
          country: 'Pakistan',
          city: 'Rawalpindi',
          industry: 'Multi-Industry Verification Showcase',
          businessCategory: 'Real Estate, Restaurant, Dental, Automotive, Legal/Tax',
          targetLeads: 10,
          preferredService: 'Website Design & Development',
          businessSize: 'SMB',
          sources: ['sample_suite'],
          includeControlBusiness: true,
          autoRunPipeline: true,
        }),
      });
      const result = await res.json();
      if (!res.ok) throw new Error(result.error || '5-Business test failed');
      await fetchDashboard(
        `Phase 11 Suite complete: ${result.insertedCount} added, ${result.pipelineResults.filter((p: { prototypeSlug: string | null }) => p.prototypeSlug).length} prototypes generated & queued for approval.`
      );
      setActiveTab('prototypes');
    } catch (err) {
      showToast(err instanceof Error ? err.message : '5-Business test failed');
    } finally {
      setRunningSampleSuite(false);
    }
  }

  const navItems = [
    { id: 'overview', label: 'Overview', icon: LayoutDashboard, badge: null },
    { id: 'discovery', label: 'Discovery Engine', icon: Compass, badge: null },
    { id: 'leads', label: 'Leads CRM', icon: Database, badge: data.metrics.totalBusinessesDiscovered || null },
    { id: 'prototypes', label: 'Website Prototypes', icon: Globe, badge: data.metrics.websitesGenerated || null },
    {
      id: 'approval',
      label: 'Human Approval',
      icon: ShieldCheck,
      badge: data.metrics.emailsAwaitingApproval || null,
      highlight: data.metrics.emailsAwaitingApproval > 0,
    },
    { id: 'emails', label: 'Email Campaigns', icon: Mail, badge: data.emails.length || null },
    { id: 'integrations', label: 'APIs & Compliance', icon: Sliders, badge: null },
  ];

  return (
    <div className="min-h-screen bg-[#1E232B] text-white flex flex-col lg:flex-row">
      {/* Crisp SactanX Sidebar */}
      <aside className="w-full lg:w-64 shrink-0 bg-[#191E25] border-b lg:border-b-0 lg:border-r border-[#2F3744] flex flex-col justify-between">
        <div>
          <div className="px-5 py-5 border-b border-[#2F3744] flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded bg-[#FF6A00] flex items-center justify-center font-bold text-white text-sm tracking-tight">
                SX
              </div>
              <div>
                <div className="text-base font-bold tracking-tight text-white leading-none">
                  Sactan<span className="text-[#FF6A00]">X</span>
                </div>
                <div className="text-[10px] text-[#9AA5B4] tracking-wider uppercase mt-0.5">AI Sales Platform</div>
              </div>
            </div>
            <button
              type="button"
              onClick={() => void fetchDashboard('Dashboard refreshed.')}
              className="p-1.5 rounded bg-[#252B35] border border-[#343D4C] text-[#9AA5B4] hover:text-white"
              title="Refresh data"
            >
              <RefreshCw className="w-3.5 h-3.5" />
            </button>
          </div>

          <nav className="p-3 space-y-1">
            {navItems.map((item) => {
              const Icon = item.icon;
              const active = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveTab(item.id)}
                  className={`w-full flex items-center justify-between gap-2 px-3 py-2.5 rounded-md text-xs font-medium transition-colors ${
                    active
                      ? 'bg-[#FF6A00] text-white font-semibold'
                      : 'text-[#9AA5B4] hover:text-white hover:bg-[#252B35]'
                  }`}
                >
                  <span className="flex items-center gap-2.5">
                    <Icon className="w-4 h-4 shrink-0" />
                    {item.label}
                  </span>
                  {item.badge !== null && (
                    <span
                      className={`px-1.5 py-0.5 rounded text-[10px] font-semibold ${
                        active
                          ? 'bg-black/25 text-white'
                          : item.highlight
                            ? 'bg-[#FF6A00] text-white'
                            : 'bg-[#252B35] text-[#CBD5E1]'
                      }`}
                    >
                      {item.badge}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>
        </div>

        <div className="p-4 border-t border-[#2F3744] text-[11px] text-[#9AA5B4] space-y-1">
          <div className="flex items-center justify-between">
            <span>Human Approval Gate</span>
            <span className="text-emerald-400 font-semibold">ENFORCED</span>
          </div>
          <div className="flex items-center justify-between">
            <span>Fabrication Guard</span>
            <span className="text-emerald-400 font-semibold">ACTIVE</span>
          </div>
          <div className="text-[10px] text-[#6E7A8A] pt-1">SactanX Digital Agency • v1.0</div>
        </div>
      </aside>

      {/* Main Content Area */}
      <main className="flex-1 min-w-0 p-5 lg:p-7 overflow-y-auto">
        {toast && (
          <div className="mb-5 px-4 py-3 rounded-md bg-[#252B35] border-l-4 border-[#FF6A00] border-y border-r border-[#343D4C] text-xs text-white flex items-center justify-between shadow-lg">
            <span>{toast}</span>
            <button type="button" onClick={() => setToast(null)} className="text-[#9AA5B4] hover:text-white ml-4">
              Dismiss
            </button>
          </div>
        )}

        {loading ? (
          <div className="min-h-[60vh] flex items-center justify-center text-sm text-[#9AA5B4]">
            <Loader2 className="w-5 h-5 animate-spin mr-2 text-[#FF6A00]" />
            Loading SactanX Platform...
          </div>
        ) : (
          <>
            {activeTab === 'overview' && (
              <OverviewView
                metrics={data.metrics}
                activityLogs={data.activityLogs}
                integrations={data.integrations}
                runningSampleSuite={runningSampleSuite}
                onRunFiveBusinessTest={() => void handleRunFiveBusinessTest()}
                onNavigate={setActiveTab}
              />
            )}

            {activeTab === 'discovery' && (
              <DiscoveryView
                campaigns={data.campaigns}
                onDiscoveryComplete={async (msg) => {
                  await fetchDashboard(msg);
                }}
              />
            )}

            {activeTab === 'leads' && (
              <LeadsCrmView
                leads={data.leads}
                prototypes={data.prototypes}
                onRefresh={fetchDashboard}
                onOpenPrototype={(slug) => {
                  setInspectProtoSlug(slug);
                  setInspectOpenEditor(false);
                  setActiveTab('prototypes');
                }}
              />
            )}

            {activeTab === 'prototypes' && (
              <PrototypeManagerView
                prototypes={data.prototypes}
                leads={data.leads}
                initialSlugToInspect={inspectProtoSlug}
                initialOpenEditor={inspectOpenEditor}
                onClearInitial={() => {
                  setInspectProtoSlug(null);
                  setInspectOpenEditor(false);
                }}
                onRefresh={fetchDashboard}
              />
            )}

            {activeTab === 'approval' && (
              <ApprovalWorkbenchView
                emails={data.emails}
                leads={data.leads}
                prototypes={data.prototypes}
                onRefresh={fetchDashboard}
                onEditWebsite={(slug) => {
                  setInspectProtoSlug(slug);
                  setInspectOpenEditor(true);
                  setActiveTab('prototypes');
                }}
              />
            )}

            {activeTab === 'emails' && (
              <EmailCampaignsView emails={data.emails} leads={data.leads} onRefresh={fetchDashboard} />
            )}

            {activeTab === 'integrations' && (
              <IntegrationsComplianceView
                integrations={data.integrations}
                suppressionList={data.suppressionList}
                onRefresh={fetchDashboard}
              />
            )}
          </>
        )}
      </main>
    </div>
  );
}
