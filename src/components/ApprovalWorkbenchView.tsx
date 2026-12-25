'use client';

import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Code2,
  ExternalLink,
  Loader2,
  Monitor,
  Pencil,
  RefreshCw,
  Send,
  ShieldCheck,
  Smartphone,
  XCircle,
} from 'lucide-react';
import type { EmailRecord, Lead, Prototype } from '@/lib/types';
import { EmailVerificationBadge, WebsiteStatusBadge } from './StatusBadges';

interface ApprovalWorkbenchViewProps {
  emails: EmailRecord[];
  leads: Lead[];
  prototypes: Prototype[];
  onRefresh: (toast?: string) => Promise<void>;
  onEditWebsite: (slug: string) => void;
}

export function ApprovalWorkbenchView({
  emails,
  leads,
  prototypes,
  onRefresh,
  onEditWebsite,
}: ApprovalWorkbenchViewProps) {
  const leadMap = useMemo(() => new Map(leads.map((l) => [l.id, l])), [leads]);
  const protoByLead = useMemo(() => new Map(prototypes.map((p) => [p.leadId, p])), [prototypes]);

  const pendingQueue = useMemo(
    () => emails.filter((e) => e.sequenceStep === 1 && e.approvalStatus === 'AWAITING_APPROVAL'),
    [emails]
  );

  const [editingId, setEditingId] = useState<string | null>(null);
  const [draftSubject, setDraftSubject] = useState('');
  const [draftBody, setDraftBody] = useState('');
  const [busyId, setBusyId] = useState<string | null>(null);
  const [deviceMode, setDeviceMode] = useState<Record<string, 'desktop' | 'mobile'>>({});

  function startEdit(email: EmailRecord) {
    setEditingId(email.id);
    setDraftSubject(email.subject);
    setDraftBody(email.body);
  }

  async function saveEdit(emailId: string) {
    setBusyId(emailId);
    try {
      const res = await fetch(`/api/emails/${emailId}/actions`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'edit', subject: draftSubject, body: draftBody }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Edit failed');
      setEditingId(null);
      await onRefresh('Updated personalized email draft and re-checked compliance.');
    } catch (err) {
      await onRefresh(err instanceof Error ? err.message : 'Failed to save edit');
    } finally {
      setBusyId(null);
    }
  }

  async function approveAndSend(emailId: string) {
    setBusyId(emailId);
    try {
      const res = await fetch(`/api/emails/${emailId}/actions`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'approve_and_send' }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Send blocked');
      await onRefresh(
        `Approved & dispatched (${data.email.sendingStatus}). Scheduled ${data.followUpsScheduled.length} follow-up(s) (+4 & +7 business days).`
      );
    } catch (err) {
      await onRefresh(err instanceof Error ? err.message : 'Approval send failed');
    } finally {
      setBusyId(null);
    }
  }

  async function rejectLead(emailId: string) {
    setBusyId(emailId);
    try {
      const res = await fetch(`/api/emails/${emailId}/actions`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'reject', reason: 'Rejected in Human Approval Workbench' }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Reject failed');
      await onRefresh(`Lead rejected and pending drafts cancelled.`);
    } catch (err) {
      await onRefresh(err instanceof Error ? err.message : 'Reject failed');
    } finally {
      setBusyId(null);
    }
  }

  async function regenerateWebsite(slug: string, emailId: string) {
    setBusyId(emailId);
    try {
      const res = await fetch(`/api/prototypes/${slug}/actions`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'regenerate' }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Regeneration failed');
      await onRefresh(`Regenerated prototype v${data.prototype.version} (QA ${data.prototype.qualityCheckScore}/100).`);
    } catch (err) {
      await onRefresh(err instanceof Error ? err.message : 'Regeneration failed');
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className="space-y-5">
      <div className="bg-[#252B35] border border-[#343D4C] rounded-lg p-5 flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2 text-[#FF6A00] text-xs font-semibold uppercase tracking-wider mb-1">
            <ShieldCheck className="w-4 h-4" /> Mandatory Human Approval Gate
          </div>
          <h2 className="text-lg font-semibold text-white">
            Outreach Approval Queue ({pendingQueue.length} Awaiting Review)
          </h2>
          <p className="text-xs text-[#9AA5B4] mt-0.5">
            No email is ever sent automatically without human review. Verify business info, email validity, website
            preview quality, and email personalization before approving.
          </p>
        </div>
      </div>

      {pendingQueue.length === 0 ? (
        <div className="bg-[#252B35] border border-[#343D4C] rounded-lg p-12 text-center text-sm text-[#9AA5B4]">
          All outreach drafts have been reviewed! Run discovery or the 5-Business E2E suite to queue new prospects for
          approval.
        </div>
      ) : (
        <div className="space-y-6">
          {pendingQueue.map((email) => {
            const lead = leadMap.get(email.leadId);
            const proto = protoByLead.get(email.leadId);
            if (!lead) return null;
            const isEditing = editingId === email.id;
            const isBusy = busyId === email.id;
            const mode = deviceMode[email.id] || 'desktop';
            const canSend = email.complianceChecks.recipientVerifiedValid && email.complianceChecks.notSuppressed;

            return (
              <div key={email.id} className="bg-[#252B35] border border-[#343D4C] rounded-lg overflow-hidden">
                {/* Top Summary Strip */}
                <div className="bg-[#1E232B] border-b border-[#343D4C] px-5 py-3.5 flex flex-wrap items-center justify-between gap-3">
                  <div className="flex flex-wrap items-center gap-3">
                    <h3 className="text-base font-semibold text-white">{lead.businessName}</h3>
                    <WebsiteStatusBadge status={lead.websiteStatus} />
                    <EmailVerificationBadge status={lead.emailVerificationStatus} />
                    <span className="text-xs text-[#9AA5B4]">
                      {[lead.area, lead.city, lead.country].filter(Boolean).join(', ')} • {lead.industry}
                    </span>
                  </div>
                  <div className="flex items-center gap-2 text-xs">
                    {proto && (
                      <a
                        href={`/preview/${proto.slug}/`}
                        target="_blank"
                        rel="noreferrer"
                        className="text-[#FF8A33] hover:underline inline-flex items-center gap-1 font-medium"
                      >
                        {email.previewUrl} <ExternalLink className="w-3.5 h-3.5" />
                      </a>
                    )}
                  </div>
                </div>

                {/* Main Split Review Grid */}
                <div className="grid grid-cols-1 xl:grid-cols-2 divide-y xl:divide-y-0 xl:divide-x divide-[#343D4C]">
                  {/* Left: Business & Contact Info + Email Composer */}
                  <div className="p-5 space-y-4">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs bg-[#1E232B] p-3.5 rounded border border-[#2F3744]">
                      <div>
                        <span className="text-[#9AA5B4] block">Contact / Owner</span>
                        <strong className="text-white">{lead.ownerName || 'Unavailable (Natural Team Greeting)'}</strong>
                      </div>
                      <div>
                        <span className="text-[#9AA5B4] block">Verified Email</span>
                        <strong className="text-white">{lead.email || 'Not found'}</strong>
                      </div>
                      <div>
                        <span className="text-[#9AA5B4] block">Phone / Address</span>
                        <span className="text-[#CBD5E1]">{lead.phone || '—'}</span>
                      </div>
                      <div>
                        <span className="text-[#9AA5B4] block">Email Verification Provider</span>
                        <span className="text-[#CBD5E1]">{lead.emailVerificationDetail?.provider || 'Pending'}</span>
                      </div>
                    </div>

                    {/* Email Subject & Body */}
                    <div className="space-y-3">
                      <div>
                        <label className="block text-[11px] font-semibold uppercase tracking-wider text-[#9AA5B4] mb-1">
                          Email Subject
                        </label>
                        {isEditing ? (
                          <input
                            type="text"
                            value={draftSubject}
                            onChange={(e) => setDraftSubject(e.target.value)}
                            className="w-full px-3 py-2 rounded bg-[#1E232B] border border-[#FF6A00] text-sm text-white"
                          />
                        ) : (
                          <div className="px-3 py-2 rounded bg-[#1E232B] border border-[#2F3744] text-sm font-medium text-white">
                            {email.subject}
                          </div>
                        )}
                      </div>

                      <div>
                        <div className="flex items-center justify-between mb-1">
                          <label className="text-[11px] font-semibold uppercase tracking-wider text-[#9AA5B4]">
                            Personalized Email Content
                          </label>
                          <span
                            className={`text-[11px] font-semibold ${
                              email.complianceChecks.wordCountInRange ? 'text-emerald-400' : 'text-amber-400'
                            }`}
                          >
                            {email.wordCount} words (Target: 60–110)
                          </span>
                        </div>
                        {isEditing ? (
                          <textarea
                            rows={13}
                            value={draftBody}
                            onChange={(e) => setDraftBody(e.target.value)}
                            className="w-full p-3 rounded bg-[#1E232B] border border-[#FF6A00] text-xs text-white leading-relaxed font-mono"
                          />
                        ) : (
                          <pre className="p-3.5 rounded bg-[#1E232B] border border-[#2F3744] text-xs text-[#E2E8F0] whitespace-pre-wrap font-sans leading-relaxed">
                            {email.body}
                          </pre>
                        )}
                      </div>

                      {/* Compliance Checklist */}
                      <div className="p-3 rounded bg-[#1E232B] border border-[#2F3744] text-xs space-y-1.5">
                        <div className="flex items-center justify-between">
                          <span className="font-semibold text-[#9AA5B4]">Compliance &amp; Deliverability Gate</span>
                          {email.complianceChecks.allPassed ? (
                            <span className="text-emerald-400 font-semibold flex items-center gap-1">
                              <CheckCircle2 className="w-3.5 h-3.5" /> All Checks Passed
                            </span>
                          ) : (
                            <span className="text-amber-400 font-semibold flex items-center gap-1">
                              <AlertTriangle className="w-3.5 h-3.5" /> Review Warnings
                            </span>
                          )}
                        </div>
                        {email.complianceChecks.warnings.length > 0 && (
                          <ul className="list-disc pl-4 text-amber-300 text-[11px] space-y-0.5">
                            {email.complianceChecks.warnings.map((w) => (
                              <li key={w}>{w}</li>
                            ))}
                          </ul>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Right: Live Embedded Website Preview */}
                  <div className="p-5 flex flex-col bg-[#1B2028]">
                    <div className="flex items-center justify-between mb-3">
                      <span className="text-xs font-semibold text-white">
                        Live Website Prototype Preview {proto ? `(QA ${proto.qualityCheckScore}/100 • ${proto.pages.length} pages)` : ''}
                      </span>
                      <div className="flex items-center gap-1 bg-[#252B35] p-1 rounded border border-[#343D4C]">
                        <button
                          type="button"
                          onClick={() => setDeviceMode((m) => ({ ...m, [email.id]: 'desktop' }))}
                          className={`p-1 rounded ${mode === 'desktop' ? 'bg-[#FF6A00] text-white' : 'text-[#9AA5B4]'}`}
                          title="Desktop view"
                        >
                          <Monitor className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setDeviceMode((m) => ({ ...m, [email.id]: 'mobile' }))}
                          className={`p-1 rounded ${mode === 'mobile' ? 'bg-[#FF6A00] text-white' : 'text-[#9AA5B4]'}`}
                          title="Mobile view"
                        >
                          <Smartphone className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                    <div className="flex-1 flex justify-center bg-[#14181F] rounded border border-[#343D4C] overflow-hidden min-h-[420px]">
                      {proto ? (
                        <iframe
                          src={`/preview/${proto.slug}/index.html`}
                          title={`Website Preview for ${lead.businessName}`}
                          className="bg-white border-0 h-[440px] transition-all"
                          style={{ width: mode === 'mobile' ? '375px' : '100%' }}
                        />
                      ) : (
                        <div className="flex items-center justify-center text-xs text-[#9AA5B4]">No prototype found</div>
                      )}
                    </div>
                  </div>
                </div>

                {/* Five Exact Approval Actions from Spec Section 9 */}
                <div className="bg-[#1E232B] border-t border-[#343D4C] px-5 py-3.5 flex flex-wrap items-center justify-between gap-3">
                  <div className="flex flex-wrap items-center gap-2">
                    {isEditing ? (
                      <>
                        <button
                          type="button"
                          onClick={() => void saveEdit(email.id)}
                          disabled={isBusy}
                          className="inline-flex items-center gap-1.5 px-4 py-2 rounded bg-[#FF6A00] hover:bg-[#E55F00] text-white text-xs font-semibold"
                        >
                          Save Email Changes
                        </button>
                        <button
                          type="button"
                          onClick={() => setEditingId(null)}
                          className="px-3 py-2 rounded bg-[#2C3340] text-xs text-[#CBD5E1]"
                        >
                          Cancel
                        </button>
                      </>
                    ) : (
                      <>
                        <button
                          type="button"
                          onClick={() => void approveAndSend(email.id)}
                          disabled={isBusy || !canSend}
                          title={!canSend ? 'Recipient must have a verified VALID email and not be suppressed' : 'Approve and send email'}
                          className="inline-flex items-center gap-1.5 px-4 py-2 rounded bg-[#FF6A00] hover:bg-[#E55F00] disabled:opacity-40 text-white text-xs font-semibold"
                        >
                          {isBusy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Send className="w-3.5 h-3.5" />}
                          APPROVE &amp; SEND
                        </button>
                        <button
                          type="button"
                          onClick={() => startEdit(email)}
                          disabled={isBusy}
                          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded bg-[#2C3340] hover:bg-[#343D4C] border border-[#3E4859] text-white text-xs font-medium"
                        >
                          <Pencil className="w-3.5 h-3.5" /> EDIT EMAIL
                        </button>
                        {proto && (
                          <>
                            <button
                              type="button"
                              onClick={() => onEditWebsite(proto.slug)}
                              disabled={isBusy}
                              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded bg-[#2C3340] hover:bg-[#343D4C] border border-[#3E4859] text-white text-xs font-medium"
                            >
                              <Code2 className="w-3.5 h-3.5" /> EDIT WEBSITE
                            </button>
                            <button
                              type="button"
                              onClick={() => void regenerateWebsite(proto.slug, email.id)}
                              disabled={isBusy}
                              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded bg-[#2C3340] hover:bg-[#343D4C] border border-[#3E4859] text-white text-xs font-medium"
                            >
                              <RefreshCw className="w-3.5 h-3.5" /> REGENERATE WEBSITE
                            </button>
                          </>
                        )}
                      </>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => void rejectLead(email.id)}
                    disabled={isBusy}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded bg-red-500/15 hover:bg-red-500/25 border border-red-500/40 text-red-300 text-xs font-semibold"
                  >
                    <XCircle className="w-3.5 h-3.5" /> REJECT LEAD
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
