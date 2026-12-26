'use client';

import { useMemo, useState } from 'react';
import { Clock, ExternalLink, Eye, Mail, Send, X } from 'lucide-react';
import type { EmailRecord, Lead, ReplyStatus } from '@/lib/types';
import { ApprovalBadge, ReplyBadge, SendingBadge } from './StatusBadges';

interface EmailCampaignsViewProps {
  emails: EmailRecord[];
  leads: Lead[];
  onRefresh: (toast?: string) => Promise<void>;
}

export function EmailCampaignsView({ emails, leads, onRefresh }: EmailCampaignsViewProps) {
  const leadMap = useMemo(() => new Map(leads.map((l) => [l.id, l])), [leads]);
  const [inspectEmail, setInspectEmail] = useState<EmailRecord | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [processingDue, setProcessingDue] = useState(false);

  async function runDueFollowUpProcessor() {
    setProcessingDue(true);
    try {
      const res = await fetch('/api/outreach/process-followups', { method: 'POST' });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Follow-up processor failed');
      await onRefresh(
        `Follow-up scheduler check complete: ${data.sentCount} due email(s) dispatched, ${data.cancelledCount} cancelled due to replies/opt-outs.`
      );
    } catch (err) {
      await onRefresh(err instanceof Error ? err.message : 'Follow-up check failed');
    } finally {
      setProcessingDue(false);
    }
  }

  async function triggerFollowUp(emailId: string) {
    setBusyId(emailId);
    try {
      const res = await fetch(`/api/emails/${emailId}/actions`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'send_followup' }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Follow-up dispatch failed');
      await onRefresh(`Follow-up dispatched (${data.sent?.length || 0} sent).`);
    } catch (err) {
      await onRefresh(err instanceof Error ? err.message : 'Follow-up failed');
    } finally {
      setBusyId(null);
    }
  }

  async function markOutcome(emailId: string, outcome: Exclude<ReplyStatus, 'NONE'>) {
    setBusyId(emailId);
    try {
      const res = await fetch(`/api/emails/${emailId}/actions`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'outcome', outcome }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to update outcome');
      await onRefresh(`Recorded "${outcome}". All queued follow-ups automatically stopped.`);
    } catch (err) {
      await onRefresh(err instanceof Error ? err.message : 'Outcome update failed');
    } finally {
      setBusyId(null);
    }
  }

  const stepLabel = (step: 1 | 2 | 3) =>
    step === 1 ? 'Initial Email' : step === 2 ? 'Follow-Up #1 (+4 bus. days)' : 'Follow-Up #2 (+7 bus. days)';

  return (
    <div className="space-y-5">
      <div className="bg-[#252B35] border border-[#343D4C] rounded-lg p-5 flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2 text-[#FF6A00] text-xs font-semibold uppercase tracking-wider mb-1">
            <Mail className="w-4 h-4" /> Outreach &amp; Follow-Up Automation
          </div>
          <h2 className="text-lg font-semibold text-white">Email Campaign Manager ({emails.length} Messages)</h2>
          <p className="text-xs text-[#9AA5B4] mt-0.5">
            Track initial personalized outreach, +4 business-day and +7 business-day follow-ups, delivery status, and
            recipient replies. Any reply, objection, or unsubscribe stops all remaining follow-ups automatically.
          </p>
        </div>
        <button
          type="button"
          onClick={() => void runDueFollowUpProcessor()}
          disabled={processingDue}
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-md bg-[#2C3340] hover:bg-[#343D4C] border border-[#3E4859] text-xs font-semibold text-white disabled:opacity-50"
        >
          <Clock className="w-3.5 h-3.5 text-[#FF6A00]" />
          {processingDue ? 'Checking Due Follow-Ups...' : 'Run Due Follow-Up Check'}
        </button>
      </div>

      <div className="bg-[#252B35] border border-[#343D4C] rounded-lg overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-[#1E232B] border-b border-[#343D4C] text-[#9AA5B4]">
              <tr>
                <th className="py-3 px-4">Business &amp; Sequence</th>
                <th className="py-3 px-3">Email Address</th>
                <th className="py-3 px-3">Subject Line</th>
                <th className="py-3 px-3">Preview URL</th>
                <th className="py-3 px-3">Approval</th>
                <th className="py-3 px-3">Sending Status</th>
                <th className="py-3 px-3">Reply / Outcome</th>
                <th className="py-3 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#2F3744]">
              {emails.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-12 text-center text-[#9AA5B4]">
                    No outreach emails drafted yet. Generate prototypes first to draft personalized emails.
                  </td>
                </tr>
              ) : (
                emails.map((email) => {
                  const lead = leadMap.get(email.leadId);
                  return (
                    <tr key={email.id} className="hover:bg-[#2C3340]/50">
                      <td className="py-3 px-4">
                        <div className="font-semibold text-white">{lead?.businessName || email.leadId}</div>
                        <div className="text-[11px] text-[#FF8A33] mt-0.5">{stepLabel(email.sequenceStep)}</div>
                        {email.scheduledFor && email.sendingStatus === 'QUEUED' && (
                          <div className="text-[10px] text-[#9AA5B4] flex items-center gap-1 mt-0.5">
                            <Clock className="w-3 h-3" /> Scheduled: {new Date(email.scheduledFor).toLocaleDateString()}
                          </div>
                        )}
                      </td>
                      <td className="py-3 px-3 text-[#E2E8F0]">{email.toEmail || 'Not found'}</td>
                      <td className="py-3 px-3 text-white max-w-[240px] truncate" title={email.subject}>
                        {email.subject}
                      </td>
                      <td className="py-3 px-3">
                        <a
                          href={email.previewUrl}
                          target="_blank"
                          rel="noreferrer"
                          className="text-[#FF8A33] hover:underline inline-flex items-center gap-1"
                        >
                          Preview <ExternalLink className="w-3 h-3" />
                        </a>
                      </td>
                      <td className="py-3 px-3">
                        <ApprovalBadge status={email.approvalStatus} />
                      </td>
                      <td className="py-3 px-3">
                        <SendingBadge status={email.sendingStatus} />
                      </td>
                      <td className="py-3 px-3">
                        <ReplyBadge status={email.replyStatus} />
                      </td>
                      <td className="py-3 px-4 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => setInspectEmail(email)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-[#2C3340] hover:bg-[#343D4C] border border-[#3E4859] text-white text-[11px]"
                          >
                            <Eye className="w-3 h-3" /> View
                          </button>
                          {email.sendingStatus === 'QUEUED' && (
                            <button
                              type="button"
                              onClick={() => void triggerFollowUp(email.id)}
                              disabled={busyId === email.id}
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-[#FF6A00] hover:bg-[#E55F00] text-white text-[11px] font-semibold"
                            >
                              <Send className="w-3 h-3" /> Send Now
                            </button>
                          )}
                          {email.sequenceStep === 1 &&
                            (email.sendingStatus === 'SENT_LIVE' || email.sendingStatus === 'SENT_SAFE_PREVIEW') && (
                              <select
                                defaultValue=""
                                onChange={(e) => {
                                  const v = e.target.value as Exclude<ReplyStatus, 'NONE'> | '';
                                  if (v) void markOutcome(email.id, v);
                                  e.target.value = '';
                                }}
                                disabled={busyId === email.id}
                                className="px-2 py-1 rounded bg-[#1E232B] border border-[#343D4C] text-[11px] text-white"
                              >
                                <option value="">Log Outcome...</option>
                                <option value="REPLIED">Replied (Stop Follow-Ups)</option>
                                <option value="INTERESTED">Interested Prospect</option>
                                <option value="MEETING_BOOKED">Meeting Booked</option>
                                <option value="CONVERTED">Converted Client</option>
                                <option value="OBJECTED">Objected (Suppress)</option>
                                <option value="UNSUBSCRIBED">Unsubscribed (Suppress)</option>
                              </select>
                            )}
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

      {/* Email Detail Modal */}
      {inspectEmail && (
        <div className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4">
          <div className="w-full max-w-2xl bg-[#252B35] border border-[#343D4C] rounded-lg overflow-hidden">
            <div className="bg-[#1E232B] px-5 py-3.5 border-b border-[#343D4C] flex items-center justify-between">
              <div>
                <h3 className="text-sm font-semibold text-white">{inspectEmail.subject}</h3>
                <p className="text-[11px] text-[#9AA5B4]">
                  To: {inspectEmail.toEmail || 'N/A'} • {inspectEmail.wordCount} words • {stepLabel(inspectEmail.sequenceStep)}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setInspectEmail(null)}
                className="p-1.5 rounded bg-[#252B35] border border-[#343D4C] text-[#9AA5B4] hover:text-white"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-5 space-y-4 max-h-[75vh] overflow-y-auto">
              <pre className="p-4 rounded bg-[#1E232B] border border-[#2F3744] text-xs text-[#E2E8F0] whitespace-pre-wrap font-sans leading-relaxed">
                {inspectEmail.body}
              </pre>
              {Object.keys(inspectEmail.deliveryLog || {}).length > 0 && (
                <div className="p-3.5 rounded bg-[#1E232B] border border-[#2F3744]">
                  <div className="text-[11px] font-semibold uppercase tracking-wider text-[#9AA5B4] mb-1.5">
                    Delivery / Schedule Metadata
                  </div>
                  <pre className="text-[11px] text-[#CBD5E1] font-mono whitespace-pre-wrap">
                    {JSON.stringify(inspectEmail.deliveryLog, null, 2)}
                  </pre>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
