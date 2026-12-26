'use client';

import { useState } from 'react';
import { Ban, CheckCircle2, KeyRound, Plus, Shield, Trash2 } from 'lucide-react';
import type { IntegrationStatus, SuppressionEntry } from '@/lib/types';

interface IntegrationsComplianceViewProps {
  integrations: IntegrationStatus[];
  suppressionList: SuppressionEntry[];
  onRefresh: (toast?: string) => Promise<void>;
}

export function IntegrationsComplianceView({
  integrations,
  suppressionList,
  onRefresh,
}: IntegrationsComplianceViewProps) {
  const [newEmail, setNewEmail] = useState('');
  const [newReason, setNewReason] = useState('Manual Do-Not-Contact');
  const [adding, setAdding] = useState(false);

  async function addSuppression(e: React.FormEvent) {
    e.preventDefault();
    if (!newEmail.trim()) return;
    setAdding(true);
    try {
      const res = await fetch('/api/suppression', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: newEmail.trim(), reason: newReason.trim() }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to add');
      setNewEmail('');
      await onRefresh(`Added ${data.entry.email} to permanent suppression list.`);
    } catch (err) {
      await onRefresh(err instanceof Error ? err.message : 'Failed to suppress email');
    } finally {
      setAdding(false);
    }
  }

  async function removeSuppression(id: string) {
    await fetch(`/api/suppression?id=${encodeURIComponent(id)}`, { method: 'DELETE' });
    await onRefresh('Removed address from suppression list.');
  }

  return (
    <div className="space-y-6">
      {/* Integrations Status Grid */}
      <div className="bg-[#252B35] border border-[#343D4C] rounded-lg p-6">
        <div className="flex items-center gap-2 text-[#FF6A00] text-xs font-semibold uppercase tracking-wider mb-1">
          <KeyRound className="w-4 h-4" /> Server-Side API Connections
        </div>
        <h2 className="text-lg font-semibold text-white">Integrations &amp; Environment Configuration</h2>
        <p className="text-xs text-[#9AA5B4] mt-1">
          All API secrets stay strictly in server-side environment variables (<code className="text-white">.env.local</code>) and
          are never exposed to browser JavaScript. Copy <code className="text-white">.env.example</code> to{' '}
          <code className="text-white">.env.local</code> to connect live providers.
        </p>

        <div className="mt-5 grid grid-cols-1 md:grid-cols-2 gap-3.5">
          {integrations.map((intg) => (
            <div key={intg.id} className="p-4 rounded-lg bg-[#1E232B] border border-[#343D4C] flex flex-col justify-between">
              <div>
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <span className="text-[10px] font-semibold uppercase tracking-wider text-[#9AA5B4]">
                      {intg.category}
                    </span>
                    <h3 className="text-sm font-semibold text-white">{intg.name}</h3>
                  </div>
                  <span
                    className={`px-2 py-0.5 rounded text-[10px] font-semibold uppercase border ${
                      intg.mode === 'live'
                        ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/35'
                        : intg.mode === 'fallback_active'
                          ? 'bg-amber-500/15 text-amber-300 border-amber-500/35'
                          : 'bg-slate-800 text-slate-300 border-slate-600'
                    }`}
                  >
                    {intg.mode === 'live'
                      ? 'LIVE CONNECTED'
                      : intg.mode === 'fallback_active'
                        ? 'FALLBACK ACTIVE'
                        : 'NOT CONFIGURED'}
                  </span>
                </div>
                <p className="text-xs text-[#9AA5B4] mt-2 leading-relaxed">{intg.description}</p>
              </div>
              {intg.envVars.length > 0 && (
                <div className="mt-3 pt-2.5 border-t border-[#2F3744] flex flex-wrap gap-1.5">
                  {intg.envVars.map((ev) => (
                    <code
                      key={ev}
                      className="text-[10px] px-2 py-0.5 rounded bg-[#252B35] border border-[#343D4C] text-[#FF8A33]"
                    >
                      {ev}
                    </code>
                  ))}
                </div>
              )}
            </div>
          ))}
        </div>
      </div>

      {/* SPF / DKIM / DMARC & Compliance Section */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <div className="bg-[#252B35] border border-[#343D4C] rounded-lg p-6 space-y-4">
          <div className="flex items-center gap-2 text-[#FF6A00] text-xs font-semibold uppercase tracking-wider">
            <Shield className="w-4 h-4" /> Email Deliverability &amp; Legal Compliance
          </div>
          <h3 className="text-base font-semibold text-white">SPF, DKIM, DMARC &amp; Outreach Guardrails</h3>
          <div className="space-y-2.5 text-xs">
            {[
              {
                title: 'SPF Record (TXT on sactanx.com)',
                detail: 'v=spf1 include:_spf.resend.com include:_spf.google.com ~all (authorize your exact SMTP/Resend sender)',
              },
              {
                title: 'DKIM Cryptographic Signing',
                detail: 'Publish 2048-bit DKIM selector TXT records generated by Resend, Postmark, or Google Workspace before setting OUTREACH_DELIVERY_MODE=live.',
              },
              {
                title: 'DMARC Policy (_dmarc.sactanx.com)',
                detail: 'v=DMARC1; p=quarantine; rua=mailto:dmarc@sactanx.com; pct=100; adkim=s; aspf=s',
              },
              {
                title: 'Zero-Impersonation Prototype Guard',
                detail: 'Every prototype includes robots noindex,nofollow, SactanX concept disclosure banners, and isolated staging URLs.',
              },
              {
                title: 'Global B2B Outreach & Privacy Compliance',
                detail: 'Uses only legitimate public business contacts, documents data provenance per field, enforces human review, and honors instant opt-out & permanent suppression (CAN-SPAM, GDPR, UK PECR & local laws).',
              },
              {
                title: 'One-Click Signed Unsubscribe (/unsubscribe)',
                detail: 'HMAC-signed opt-out links automatically suppress the email and cancel all scheduled follow-ups.',
              },
            ].map((item) => (
              <div key={item.title} className="p-3 rounded bg-[#1E232B] border border-[#2F3744] flex items-start gap-2.5">
                <CheckCircle2 className="w-4 h-4 text-[#FF6A00] shrink-0 mt-0.5" />
                <div>
                  <div className="font-semibold text-white">{item.title}</div>
                  <div className="text-[#9AA5B4] mt-0.5 leading-relaxed">{item.detail}</div>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Suppression List Manager */}
        <div className="bg-[#252B35] border border-[#343D4C] rounded-lg p-6 space-y-4">
          <div className="flex items-center gap-2 text-[#FF6A00] text-xs font-semibold uppercase tracking-wider">
            <Ban className="w-4 h-4" /> Unsubscribe Suppression List ({suppressionList.length})
          </div>
          <h3 className="text-base font-semibold text-white">Blocked &amp; Opted-Out Contacts</h3>
          <p className="text-xs text-[#9AA5B4]">
            Any address listed here is permanently blocked across verification, human approval, and automated follow-up
            jobs.
          </p>

          <form onSubmit={addSuppression} className="flex flex-wrap gap-2">
            <input
              type="email"
              required
              value={newEmail}
              onChange={(e) => setNewEmail(e.target.value)}
              placeholder="contact@domain.com"
              className="flex-1 min-w-[160px] px-3 py-2 rounded bg-[#1E232B] border border-[#343D4C] text-xs text-white"
            />
            <input
              type="text"
              value={newReason}
              onChange={(e) => setNewReason(e.target.value)}
              placeholder="Reason"
              className="w-40 px-3 py-2 rounded bg-[#1E232B] border border-[#343D4C] text-xs text-white"
            />
            <button
              type="submit"
              disabled={adding}
              className="inline-flex items-center gap-1 px-3 py-2 rounded bg-[#FF6A00] hover:bg-[#E55F00] text-white text-xs font-semibold"
            >
              <Plus className="w-3.5 h-3.5" /> Suppress
            </button>
          </form>

          <div className="space-y-2 max-h-[280px] overflow-y-auto">
            {suppressionList.length === 0 ? (
              <div className="text-xs text-[#9AA5B4] py-6 text-center border border-dashed border-[#343D4C] rounded">
                Suppression list is currently empty.
              </div>
            ) : (
              suppressionList.map((entry) => (
                <div
                  key={entry.id}
                  className="flex items-center justify-between gap-2 p-3 rounded bg-[#1E232B] border border-[#2F3744] text-xs"
                >
                  <div className="min-w-0">
                    <div className="font-semibold text-white truncate">{entry.email}</div>
                    <div className="text-[11px] text-[#9AA5B4]">
                      {entry.reason} • {entry.source}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => void removeSuppression(entry.id)}
                    className="p-1.5 rounded text-[#9AA5B4] hover:text-red-400 hover:bg-red-500/10"
                    title="Remove from suppression list"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
