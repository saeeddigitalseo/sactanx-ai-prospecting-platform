'use client';

import { useMemo, useState } from 'react';
import {
  CheckCircle2,
  ExternalLink,
  Eye,
  FileSearch,
  Loader2,
  MapPin,
  Play,
  Save,
  Search,
  X,
} from 'lucide-react';
import type { Lead, Prototype } from '@/lib/types';
import {
  EmailVerificationBadge,
  LeadScoreBar,
  OutreachStatusBadge,
  WebsiteStatusBadge,
} from './StatusBadges';

interface LeadsCrmViewProps {
  leads: Lead[];
  prototypes: Prototype[];
  onRefresh: (toast?: string) => Promise<void>;
  onOpenPrototype: (slug: string) => void;
}

export function LeadsCrmView({ leads, prototypes, onRefresh, onOpenPrototype }: LeadsCrmViewProps) {
  const [search, setSearch] = useState('');
  const [websiteFilter, setWebsiteFilter] = useState('ALL');
  const [emailFilter, setEmailFilter] = useState('ALL');
  const [selectedLeadId, setSelectedLeadId] = useState<string | null>(null);
  const [busyLeadId, setBusyLeadId] = useState<string | null>(null);
  const [editOwner, setEditOwner] = useState('');
  const [editEmail, setEditEmail] = useState('');
  const [savingContact, setSavingContact] = useState(false);

  const protoByLead = useMemo(() => {
    const map = new Map<string, Prototype>();
    prototypes.forEach((p) => map.set(p.leadId, p));
    return map;
  }, [prototypes]);

  const filtered = useMemo(() => {
    return leads.filter((l) => {
      const q = search.trim().toLowerCase();
      if (
        q &&
        !`${l.businessName} ${l.industry} ${l.city} ${l.area || ''} ${l.email || ''}`.toLowerCase().includes(q)
      ) {
        return false;
      }
      if (websiteFilter !== 'ALL' && l.websiteStatus !== websiteFilter) return false;
      if (emailFilter !== 'ALL' && l.emailVerificationStatus !== emailFilter) return false;
      return true;
    });
  }, [leads, search, websiteFilter, emailFilter]);

  const selectedLead = useMemo(() => leads.find((l) => l.id === selectedLeadId) || null, [leads, selectedLeadId]);

  function openInspector(lead: Lead) {
    setSelectedLeadId(lead.id);
    setEditOwner(lead.ownerName || '');
    setEditEmail(lead.email || '');
  }

  async function runAction(leadId: string, action: string, label: string) {
    setBusyLeadId(leadId);
    try {
      const res = await fetch(`/api/leads/${leadId}/pipeline`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || `${label} failed`);
      await onRefresh(data.gatedReason ? data.gatedReason : `${label} completed.`);
    } catch (err) {
      await onRefresh(err instanceof Error ? err.message : `${label} failed`);
    } finally {
      setBusyLeadId(null);
    }
  }

  async function saveContactUpdate(leadId: string) {
    setSavingContact(true);
    try {
      const res = await fetch(`/api/leads/${leadId}/pipeline`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ownerName: editOwner.trim() || null,
          email: editEmail.trim() || null,
          emailSource: editEmail.trim() ? 'Verified Agency Contact Entry' : null,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Update failed');
      await onRefresh(`Updated contact & re-verified email (${data.lead.emailVerificationStatus}).`);
    } catch (err) {
      await onRefresh(err instanceof Error ? err.message : 'Contact update failed');
    } finally {
      setSavingContact(false);
    }
  }

  return (
    <div className="space-y-4">
      {/* Filter Toolbar */}
      <div className="bg-[#252B35] border border-[#343D4C] rounded-lg p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="relative flex-1 min-w-[220px] max-w-md">
          <Search className="w-4 h-4 text-[#6E7A8A] absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search business, industry, city, email..."
            className="w-full pl-9 pr-3 py-2 rounded bg-[#1E232B] border border-[#343D4C] text-xs text-white focus:outline-none focus:border-[#FF6A00]"
          />
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          <select
            value={websiteFilter}
            onChange={(e) => setWebsiteFilter(e.target.value)}
            className="px-3 py-2 rounded bg-[#1E232B] border border-[#343D4C] text-xs text-white"
          >
            <option value="ALL">All Website Statuses</option>
            <option value="NO_WEBSITE_FOUND">NO WEBSITE FOUND</option>
            <option value="WEBSITE_EXISTS">WEBSITE EXISTS</option>
            <option value="WEBSITE_BROKEN">WEBSITE BROKEN</option>
            <option value="WEBSITE_OUTDATED">WEBSITE OUTDATED</option>
            <option value="WEBSITE_STATUS_UNCLEAR">STATUS UNCLEAR</option>
          </select>
          <select
            value={emailFilter}
            onChange={(e) => setEmailFilter(e.target.value)}
            className="px-3 py-2 rounded bg-[#1E232B] border border-[#343D4C] text-xs text-white"
          >
            <option value="ALL">All Email Statuses</option>
            <option value="VALID">VALID</option>
            <option value="ACCEPT_ALL">ACCEPT-ALL</option>
            <option value="INVALID">INVALID</option>
            <option value="UNKNOWN">UNKNOWN</option>
            <option value="NOT_FOUND">NOT FOUND</option>
          </select>
          <span className="text-xs text-[#9AA5B4] px-2">{filtered.length} lead(s)</span>
        </div>
      </div>

      {/* Leads CRM Table */}
      <div className="bg-[#252B35] border border-[#343D4C] rounded-lg overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-[#1E232B] border-b border-[#343D4C] text-[#9AA5B4]">
              <tr>
                <th className="py-3 px-4">Business &amp; Location</th>
                <th className="py-3 px-3">Industry</th>
                <th className="py-3 px-3">Phone &amp; Profiles</th>
                <th className="py-3 px-3">Email &amp; Verification</th>
                <th className="py-3 px-3">Website Status</th>
                <th className="py-3 px-3">Preview URL</th>
                <th className="py-3 px-3">Service</th>
                <th className="py-3 px-3">Score</th>
                <th className="py-3 px-3">Outreach</th>
                <th className="py-3 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#2F3744]">
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={10} className="py-12 text-center text-[#9AA5B4]">
                    No leads match your current filter. Run a discovery campaign or the 5-business verification suite.
                  </td>
                </tr>
              ) : (
                filtered.map((lead) => {
                  const proto = protoByLead.get(lead.id);
                  const isBusy = busyLeadId === lead.id;
                  return (
                    <tr key={lead.id} className="hover:bg-[#2C3340]/50 transition-colors">
                      <td className="py-3 px-4">
                        <div className="font-semibold text-white">{lead.businessName}</div>
                        <div className="text-[11px] text-[#9AA5B4] flex items-center gap-1 mt-0.5">
                          <MapPin className="w-3 h-3 text-[#6E7A8A]" />
                          {[lead.area, lead.city, lead.country].filter(Boolean).join(', ')}
                        </div>
                        {lead.ownerName && (
                          <div className="text-[11px] text-[#CBD5E1] mt-0.5">Owner: {lead.ownerName}</div>
                        )}
                      </td>
                      <td className="py-3 px-3">
                        <div className="text-white font-medium">{lead.industry}</div>
                        <div className="text-[11px] text-[#9AA5B4]">{lead.businessCategory}</div>
                      </td>
                      <td className="py-3 px-3">
                        <div className="text-[#E2E8F0]">{lead.phone || '—'}</div>
                        <div className="flex items-center gap-2 mt-1">
                          {lead.gbpUrl && (
                            <a
                              href={lead.gbpUrl}
                              target="_blank"
                              rel="noreferrer"
                              className="text-[11px] text-[#FF8A33] hover:underline"
                            >
                              GBP
                            </a>
                          )}
                          {lead.linkedinUrl && (
                            <a
                              href={lead.linkedinUrl}
                              target="_blank"
                              rel="noreferrer"
                              className="text-[11px] text-sky-400 hover:underline"
                            >
                              LinkedIn
                            </a>
                          )}
                          {lead.facebookUrl && (
                            <a
                              href={lead.facebookUrl}
                              target="_blank"
                              rel="noreferrer"
                              className="text-[11px] text-indigo-300 hover:underline"
                            >
                              FB
                            </a>
                          )}
                        </div>
                      </td>
                      <td className="py-3 px-3">
                        <div className="text-[#E2E8F0] mb-1 truncate max-w-[180px]" title={lead.email || ''}>
                          {lead.email || 'Not found'}
                        </div>
                        <EmailVerificationBadge status={lead.emailVerificationStatus} />
                      </td>
                      <td className="py-3 px-3">
                        <WebsiteStatusBadge status={lead.websiteStatus} />
                        {lead.websiteUrlFound && (
                          <div className="text-[10px] text-[#9AA5B4] mt-1 truncate max-w-[140px]">
                            {lead.websiteUrlFound}
                          </div>
                        )}
                      </td>
                      <td className="py-3 px-3">
                        {proto ? (
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => onOpenPrototype(proto.slug)}
                              className="text-[#FF6A00] hover:underline font-medium flex items-center gap-1"
                            >
                              <Eye className="w-3.5 h-3.5" /> Preview
                            </button>
                            <a
                              href={proto.stagingUrl || `/preview/${proto.slug}/`}
                              target="_blank"
                              rel="noreferrer"
                              className="text-[#9AA5B4] hover:text-white"
                              title="Open preview in new tab"
                            >
                              <ExternalLink className="w-3.5 h-3.5" />
                            </a>
                          </div>
                        ) : (
                          <span className="text-[#6E7A8A]">—</span>
                        )}
                      </td>
                      <td className="py-3 px-3 text-[#CBD5E1] max-w-[140px]">{lead.recommendedService}</td>
                      <td className="py-3 px-3">
                        <LeadScoreBar score={lead.leadScore} />
                      </td>
                      <td className="py-3 px-3">
                        <OutreachStatusBadge status={lead.outreachStatus} />
                      </td>
                      <td className="py-3 px-4 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => runAction(lead.id, 'full', 'Full Pipeline')}
                            disabled={isBusy}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded bg-[#FF6A00] hover:bg-[#E55F00] disabled:opacity-50 text-white text-[11px] font-semibold"
                            title="Run Detect -> Verify -> Research -> Generate Website -> Draft Email"
                          >
                            {isBusy ? <Loader2 className="w-3 h-3 animate-spin" /> : <Play className="w-3 h-3" />}
                            Run Pipeline
                          </button>
                          <button
                            type="button"
                            onClick={() => openInspector(lead)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded bg-[#2C3340] hover:bg-[#343D4C] border border-[#3E4859] text-white text-[11px] font-medium"
                          >
                            <FileSearch className="w-3 h-3" /> Inspect
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Lead Inspector Slide-Over Modal */}
      {selectedLead && (
        <div className="fixed inset-0 z-50 bg-black/70 flex justify-end">
          <div className="w-full max-w-2xl bg-[#1E232B] border-l border-[#343D4C] h-full overflow-y-auto p-6 space-y-6">
            <div className="flex items-start justify-between gap-4 border-b border-[#343D4C] pb-4">
              <div>
                <span className="text-[11px] font-semibold uppercase tracking-wider text-[#FF6A00]">
                  Lead Intelligence &amp; Provenance Record
                </span>
                <h3 className="text-xl font-semibold text-white mt-0.5">{selectedLead.businessName}</h3>
                <p className="text-xs text-[#9AA5B4]">
                  {selectedLead.industry} • {[selectedLead.area, selectedLead.city, selectedLead.country].filter(Boolean).join(', ')}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedLeadId(null)}
                className="p-1.5 rounded bg-[#252B35] border border-[#343D4C] text-[#9AA5B4] hover:text-white"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Modular Stage Controls */}
            <div className="flex flex-wrap gap-2">
              {[
                { action: 'detect', label: '1. Detect Website' },
                { action: 'verify_email', label: '2. Verify Email' },
                { action: 'research', label: '3. AI Research' },
                { action: 'generate_website', label: '4. Generate Website' },
                { action: 'draft_email', label: '5. Draft Email' },
              ].map((btn) => (
                <button
                  key={btn.action}
                  type="button"
                  onClick={() => runAction(selectedLead.id, btn.action, btn.label)}
                  disabled={busyLeadId === selectedLead.id}
                  className="px-3 py-1.5 rounded bg-[#252B35] hover:bg-[#2C3340] border border-[#343D4C] text-xs font-medium text-white disabled:opacity-50"
                >
                  {btn.label}
                </button>
              ))}
            </div>

            {/* Verified Contact Editor */}
            <div className="bg-[#252B35] border border-[#343D4C] rounded-lg p-4 space-y-3">
              <div className="flex items-center justify-between">
                <h4 className="text-xs font-semibold uppercase tracking-wider text-[#9AA5B4]">
                  Contact &amp; Email Verification
                </h4>
                <EmailVerificationBadge status={selectedLead.emailVerificationStatus} />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] text-[#9AA5B4] mb-1">Owner / Contact Name (leave blank if unknown)</label>
                  <input
                    type="text"
                    value={editOwner}
                    onChange={(e) => setEditOwner(e.target.value)}
                    placeholder="Never invented"
                    className="w-full px-3 py-1.5 rounded bg-[#1E232B] border border-[#343D4C] text-xs text-white"
                  />
                </div>
                <div>
                  <label className="block text-[11px] text-[#9AA5B4] mb-1">Verified Public Email</label>
                  <input
                    type="email"
                    value={editEmail}
                    onChange={(e) => setEditEmail(e.target.value)}
                    placeholder="Add verified email to trigger DNS MX check"
                    className="w-full px-3 py-1.5 rounded bg-[#1E232B] border border-[#343D4C] text-xs text-white"
                  />
                </div>
              </div>
              {selectedLead.emailVerificationDetail && (
                <div className="text-[11px] text-[#CBD5E1] bg-[#1E232B] p-2.5 rounded border border-[#2F3744]">
                  <div>
                    <strong>Provider:</strong> {selectedLead.emailVerificationDetail.provider}
                  </div>
                  <div className="mt-0.5 text-[#9AA5B4]">{selectedLead.emailVerificationDetail.reason}</div>
                  {selectedLead.emailVerificationDetail.mxHosts.length > 0 && (
                    <div className="mt-0.5 text-emerald-300">
                      MX Hosts: {selectedLead.emailVerificationDetail.mxHosts.join(', ')}
                    </div>
                  )}
                </div>
              )}
              <button
                type="button"
                onClick={() => saveContactUpdate(selectedLead.id)}
                disabled={savingContact}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded bg-[#FF6A00] hover:bg-[#E55F00] text-white text-xs font-semibold"
              >
                <Save className="w-3.5 h-3.5" />
                {savingContact ? 'Saving & Verifying MX...' : 'Save Contact & Re-Verify Email'}
              </button>
            </div>

            {/* 6-Step Website Detection Log */}
            <div className="bg-[#252B35] border border-[#343D4C] rounded-lg p-4 space-y-2.5">
              <div className="flex items-center justify-between">
                <h4 className="text-xs font-semibold uppercase tracking-wider text-[#9AA5B4]">
                  Multi-Step Website Detection Evidence
                </h4>
                <WebsiteStatusBadge status={selectedLead.websiteStatus} />
              </div>
              {selectedLead.websiteDetectionLog.length === 0 ? (
                <p className="text-xs text-[#9AA5B4]">Detection has not been executed yet.</p>
              ) : (
                <div className="space-y-2">
                  {selectedLead.websiteDetectionLog.map((s) => (
                    <div key={s.step} className="p-2.5 rounded bg-[#1E232B] border border-[#2F3744] text-xs">
                      <div className="flex items-center justify-between">
                        <span className="font-semibold text-white">
                          Step {s.step}: {s.name}
                        </span>
                        <span className="text-[10px] uppercase font-semibold text-[#FF8A33]">{s.outcome}</span>
                      </div>
                      <p className="text-[#9AA5B4] mt-1">{s.details}</p>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* AI Business Research Brief */}
            {selectedLead.researchBrief && (
              <div className="bg-[#252B35] border border-[#343D4C] rounded-lg p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <h4 className="text-xs font-semibold uppercase tracking-wider text-[#9AA5B4]">
                    AI Business Research Brief ({selectedLead.researchBrief.industryArchetype})
                  </h4>
                  <span className="text-[10px] px-2 py-0.5 rounded bg-[#1E232B] text-[#FF8A33] border border-[#343D4C]">
                    {selectedLead.researchBrief.generatedBy}
                  </span>
                </div>
                <p className="text-xs text-[#E2E8F0] leading-relaxed">{selectedLead.researchBrief.businessSummary}</p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                  <div className="bg-[#1E232B] p-3 rounded border border-[#2F3744]">
                    <strong className="text-emerald-300 block mb-1">Verified Facts Used</strong>
                    <ul className="space-y-1 text-[#CBD5E1] list-disc pl-4">
                      {selectedLead.researchBrief.verifiedFactsUsed.map((f) => (
                        <li key={f}>{f}</li>
                      ))}
                    </ul>
                  </div>
                  <div className="bg-[#1E232B] p-3 rounded border border-[#2F3744]">
                    <strong className="text-amber-300 block mb-1">Explicit Placeholders (Zero Fabrication)</strong>
                    <ul className="space-y-1 text-[#CBD5E1] list-disc pl-4">
                      {selectedLead.researchBrief.explicitPlaceholders.map((p) => (
                        <li key={p}>{p}</li>
                      ))}
                    </ul>
                  </div>
                </div>
                <div className="bg-[#1E232B] p-3 rounded border border-[#2F3744] text-xs">
                  <strong className="text-white block mb-1">
                    Planned Sitemap ({selectedLead.researchBrief.recommendedSitemap.length} Pages)
                  </strong>
                  <div className="flex flex-wrap gap-1.5 mt-1">
                    {selectedLead.researchBrief.recommendedSitemap.map((pg) => (
                      <span key={pg.filename} className="px-2 py-0.5 rounded bg-[#252B35] border border-[#343D4C] text-[#CBD5E1]">
                        {pg.navLabel} ({pg.filename})
                      </span>
                    ))}
                  </div>
                </div>
              </div>
            )}

            {/* Data Provenance */}
            <div className="bg-[#252B35] border border-[#343D4C] rounded-lg p-4">
              <h4 className="text-xs font-semibold uppercase tracking-wider text-[#9AA5B4] mb-2">
                Field-Level Data Provenance
              </h4>
              <div className="space-y-1.5">
                {Object.entries(selectedLead.dataProvenance).map(([field, prov]) => (
                  <div key={field} className="flex items-center justify-between text-xs bg-[#1E232B] px-3 py-1.5 rounded">
                    <span className="font-mono text-[#FF8A33]">{field}</span>
                    <span className="text-[#CBD5E1] flex items-center gap-1.5">
                      {prov.verified && <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />}
                      {prov.source}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
