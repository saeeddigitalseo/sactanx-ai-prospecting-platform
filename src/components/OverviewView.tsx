'use client';

import {
  Activity,
  ArrowRight,
  Building2,
  CheckCircle2,
  Globe,
  GlobeLock,
  Mail,
  MailCheck,
  Play,
  Send,
  ShieldAlert,
  Sparkles,
  Users,
} from 'lucide-react';
import type { ActivityLog, DashboardMetrics, IntegrationStatus } from '@/lib/types';

interface OverviewViewProps {
  metrics: DashboardMetrics;
  activityLogs: ActivityLog[];
  integrations: IntegrationStatus[];
  runningSampleSuite: boolean;
  onRunFiveBusinessTest: () => void;
  onNavigate: (tab: string) => void;
}

export function OverviewView({
  metrics,
  activityLogs,
  integrations,
  runningSampleSuite,
  onRunFiveBusinessTest,
  onNavigate,
}: OverviewViewProps) {
  const kpiCards = [
    { label: 'Total Businesses Discovered', value: metrics.totalBusinessesDiscovered, icon: Building2, accent: false },
    { label: 'Businesses Without Websites', value: metrics.businessesWithoutWebsites, icon: GlobeLock, accent: true },
    { label: 'Businesses With Websites', value: metrics.businessesWithWebsites, icon: Globe, accent: false },
    { label: 'Qualified Prospects', value: metrics.qualifiedProspects, icon: Users, accent: true },
    { label: 'Emails Discovered', value: metrics.emailsDiscovered, icon: Mail, accent: false },
    { label: 'Verified Emails (VALID)', value: metrics.verifiedEmails, icon: MailCheck, accent: false },
    { label: 'Websites Generated', value: metrics.websitesGenerated, icon: Sparkles, accent: true },
    { label: 'Websites Awaiting Review', value: metrics.websitesAwaitingReview, icon: ShieldAlert, accent: false },
    { label: 'Websites Deployed / Live Preview', value: metrics.websitesDeployed, icon: Globe, accent: false },
    { label: 'Emails Awaiting Approval', value: metrics.emailsAwaitingApproval, icon: ShieldAlert, accent: true },
    { label: 'Emails Sent', value: metrics.emailsSent, icon: Send, accent: false },
    { label: 'Replies Received', value: metrics.repliesReceived, icon: MailCheck, accent: false },
    { label: 'Interested Prospects', value: metrics.interestedProspects, icon: CheckCircle2, accent: false },
    { label: 'Meetings Booked', value: metrics.meetingsBooked, icon: CheckCircle2, accent: false },
    { label: 'Converted Clients', value: metrics.convertedClients, icon: CheckCircle2, accent: true },
  ];

  const missingApis = integrations.filter((i) => !i.configured);

  return (
    <div className="space-y-6">
      {/* Header Action Bar */}
      <div className="bg-[#252B35] border border-[#343D4C] rounded-lg p-6 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div>
          <span className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#FF6A00]">
            SactanX Intelligent Sales Engine
          </span>
          <h1 className="text-2xl font-semibold text-white mt-1">Agency Prospecting &amp; Prototype Command Center</h1>
          <p className="text-sm text-[#9AA5B4] mt-1 max-w-2xl">
            Discover local businesses without official websites, verify public contacts, generate industry-specific
            multi-page website concepts, and send human-approved personalized outreach.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-3 shrink-0">
          <button
            type="button"
            onClick={onRunFiveBusinessTest}
            disabled={runningSampleSuite}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-md bg-[#FF6A00] hover:bg-[#E55F00] disabled:opacity-50 text-white text-sm font-semibold transition-colors"
          >
            <Play className="w-4 h-4" />
            {runningSampleSuite ? 'Running 5-Business E2E Suite...' : 'Run 5-Business E2E Test'}
          </button>
          <button
            type="button"
            onClick={() => onNavigate('discovery')}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-md bg-[#2C3340] hover:bg-[#343D4C] border border-[#3E4859] text-white text-sm font-medium transition-colors"
          >
            New Campaign <ArrowRight className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* All 15 KPI Metrics from Spec Section 11 */}
      <div>
        <div className="flex items-center justify-between mb-3">
          <h2 className="text-sm font-semibold uppercase tracking-wider text-[#9AA5B4]">Pipeline KPIs (15 Core Metrics)</h2>
          {metrics.emailsAwaitingApproval > 0 && (
            <button
              type="button"
              onClick={() => onNavigate('approval')}
              className="text-xs font-semibold text-[#FF6A00] hover:underline"
            >
              {metrics.emailsAwaitingApproval} email(s) awaiting human approval →
            </button>
          )}
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5 gap-3.5">
          {kpiCards.map((kpi) => {
            const Icon = kpi.icon;
            return (
              <div
                key={kpi.label}
                className="bg-[#252B35] border border-[#343D4C] rounded-lg p-4 flex flex-col justify-between"
              >
                <div className="flex items-start justify-between gap-2">
                  <span className="text-xs text-[#9AA5B4] leading-snug">{kpi.label}</span>
                  <Icon className={`w-4 h-4 shrink-0 ${kpi.accent ? 'text-[#FF6A00]' : 'text-[#6E7A8A]'}`} />
                </div>
                <div className="mt-3 flex items-baseline justify-between">
                  <span className={`text-2xl font-semibold ${kpi.accent && kpi.value > 0 ? 'text-[#FF6A00]' : 'text-white'}`}>
                    {kpi.value}
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Lower Two-Column Panel: Activity Feed + Integration Readiness */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        <div className="lg:col-span-2 bg-[#252B35] border border-[#343D4C] rounded-lg p-5">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-sm font-semibold text-white flex items-center gap-2">
              <Activity className="w-4 h-4 text-[#FF6A00]" />
              Live Pipeline Activity Log
            </h2>
            <span className="text-xs text-[#9AA5B4]">{activityLogs.length} recent events</span>
          </div>
          {activityLogs.length === 0 ? (
            <div className="text-sm text-[#9AA5B4] py-8 text-center border border-dashed border-[#343D4C] rounded-md">
              No pipeline activity yet. Click <strong className="text-white">Run 5-Business E2E Test</strong> or launch a
              live discovery campaign.
            </div>
          ) : (
            <div className="space-y-2.5 max-h-[360px] overflow-y-auto pr-1">
              {activityLogs.slice(0, 20).map((log) => (
                <div
                  key={log.id}
                  className="flex items-start justify-between gap-3 p-3 rounded bg-[#1E232B] border border-[#2F3744]"
                >
                  <div className="min-w-0">
                    <span className="inline-block text-[10px] font-semibold uppercase tracking-wider text-[#FF6A00] mb-0.5">
                      {log.eventType.replace(/_/g, ' ')}
                    </span>
                    <p className="text-xs text-[#E2E8F0] leading-relaxed">{log.message}</p>
                  </div>
                  <span className="text-[11px] text-[#6E7A8A] whitespace-nowrap shrink-0">
                    {new Date(log.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="bg-[#252B35] border border-[#343D4C] rounded-lg p-5 flex flex-col justify-between">
          <div>
            <h2 className="text-sm font-semibold text-white mb-1">Integration &amp; API Readiness</h2>
            <p className="text-xs text-[#9AA5B4] mb-4">
              {integrations.length - missingApis.length} of {integrations.length} connectors active; fallbacks cover local
              discovery, DNS MX verification, and staging previews.
            </p>
            <div className="space-y-2">
              {integrations.slice(0, 7).map((item) => (
                <div
                  key={item.id}
                  className="flex items-center justify-between gap-2 px-3 py-2 rounded bg-[#1E232B] border border-[#2F3744]"
                >
                  <span className="text-xs text-[#E2E8F0] truncate">{item.name}</span>
                  <span
                    className={`text-[10px] font-semibold uppercase px-2 py-0.5 rounded ${
                      item.mode === 'live'
                        ? 'bg-emerald-500/15 text-emerald-300'
                        : item.mode === 'fallback_active'
                          ? 'bg-amber-500/15 text-amber-300'
                          : 'bg-slate-700 text-slate-300'
                    }`}
                  >
                    {item.mode === 'live' ? 'LIVE' : item.mode === 'fallback_active' ? 'FALLBACK' : 'KEY NEEDED'}
                  </span>
                </div>
              ))}
            </div>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('integrations')}
            className="mt-4 w-full py-2 rounded bg-[#2C3340] hover:bg-[#343D4C] border border-[#3E4859] text-xs font-semibold text-white transition-colors"
          >
            Configure API Keys &amp; Compliance →
          </button>
        </div>
      </div>
    </div>
  );
}
