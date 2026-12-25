'use client';

import type {
  DeploymentStatus,
  EmailApprovalStatus,
  EmailSendingStatus,
  EmailVerificationStatus,
  OutreachStatus,
  PrototypeApprovalStatus,
  ReplyStatus,
  WebsiteStatus,
} from '@/lib/types';

const base = 'inline-flex items-center px-2.5 py-0.5 rounded text-[11px] font-semibold tracking-wide whitespace-nowrap border';

export function WebsiteStatusBadge({ status }: { status: WebsiteStatus }) {
  const map: Record<WebsiteStatus, { label: string; cls: string }> = {
    NO_WEBSITE_FOUND: { label: 'NO WEBSITE FOUND', cls: 'bg-[#FF6A00]/15 text-[#FF8A33] border-[#FF6A00]/40' },
    WEBSITE_EXISTS: { label: 'WEBSITE EXISTS', cls: 'bg-slate-700/60 text-slate-300 border-slate-600' },
    WEBSITE_BROKEN: { label: 'WEBSITE BROKEN', cls: 'bg-red-500/15 text-red-300 border-red-500/35' },
    WEBSITE_OUTDATED: { label: 'WEBSITE OUTDATED', cls: 'bg-amber-500/15 text-amber-300 border-amber-500/35' },
    WEBSITE_STATUS_UNCLEAR: { label: 'STATUS UNCLEAR', cls: 'bg-slate-800 text-slate-400 border-slate-700' },
  };
  const v = map[status] || map.WEBSITE_STATUS_UNCLEAR;
  return <span className={`${base} ${v.cls}`}>{v.label}</span>;
}

export function EmailVerificationBadge({ status }: { status: EmailVerificationStatus }) {
  const map: Record<EmailVerificationStatus, { label: string; cls: string }> = {
    VALID: { label: 'VALID', cls: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/35' },
    INVALID: { label: 'INVALID', cls: 'bg-red-500/15 text-red-300 border-red-500/35' },
    ACCEPT_ALL: { label: 'ACCEPT-ALL', cls: 'bg-amber-500/15 text-amber-300 border-amber-500/35' },
    UNKNOWN: { label: 'UNKNOWN', cls: 'bg-slate-700/60 text-slate-300 border-slate-600' },
    NOT_FOUND: { label: 'NOT FOUND', cls: 'bg-slate-800 text-slate-400 border-slate-700' },
  };
  const v = map[status] || map.NOT_FOUND;
  return <span className={`${base} ${v.cls}`}>{v.label}</span>;
}

export function OutreachStatusBadge({ status }: { status: OutreachStatus }) {
  const color =
    status === 'CONVERTED'
      ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40'
      : ['INTERESTED', 'MEETING_BOOKED', 'REPLIED'].includes(status)
        ? 'bg-sky-500/15 text-sky-300 border-sky-500/35'
        : ['AWAITING_APPROVAL', 'PROTOTYPE_GENERATED'].includes(status)
          ? 'bg-[#FF6A00]/15 text-[#FF8A33] border-[#FF6A00]/40'
          : ['EMAIL_SENT', 'FOLLOW_UP_1_SENT', 'FOLLOW_UP_2_SENT', 'APPROVED'].includes(status)
            ? 'bg-indigo-500/15 text-indigo-300 border-indigo-500/35'
            : ['REJECTED', 'DISQUALIFIED', 'UNSUBSCRIBED'].includes(status)
              ? 'bg-red-500/15 text-red-300 border-red-500/35'
              : 'bg-slate-700/60 text-slate-300 border-slate-600';

  return <span className={`${base} ${color}`}>{status.replace(/_/g, ' ')}</span>;
}

export function ApprovalBadge({ status }: { status: EmailApprovalStatus | PrototypeApprovalStatus }) {
  const cls =
    status === 'APPROVED'
      ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/35'
      : status === 'REJECTED'
        ? 'bg-red-500/15 text-red-300 border-red-500/35'
        : 'bg-[#FF6A00]/15 text-[#FF8A33] border-[#FF6A00]/40';
  return <span className={`${base} ${cls}`}>{status.replace(/_/g, ' ')}</span>;
}

export function SendingBadge({ status }: { status: EmailSendingStatus }) {
  const cls =
    status === 'SENT_LIVE'
      ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/35'
      : status === 'SENT_SAFE_PREVIEW'
        ? 'bg-sky-500/15 text-sky-300 border-sky-500/35'
        : status === 'QUEUED'
          ? 'bg-amber-500/15 text-amber-300 border-amber-500/35'
          : ['FAILED', 'BLOCKED_SUPPRESSED', 'CANCELLED'].includes(status)
            ? 'bg-red-500/15 text-red-300 border-red-500/35'
            : 'bg-slate-700/60 text-slate-300 border-slate-600';
  return <span className={`${base} ${cls}`}>{status.replace(/_/g, ' ')}</span>;
}

export function DeploymentBadge({ status }: { status: DeploymentStatus }) {
  const cls =
    status === 'DEPLOYED_STAGING'
      ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/35'
      : status === 'DEPLOY_APPROVED'
        ? 'bg-sky-500/15 text-sky-300 border-sky-500/35'
        : status === 'DEPLOY_FAILED'
          ? 'bg-red-500/15 text-red-300 border-red-500/35'
          : 'bg-slate-700/60 text-slate-300 border-slate-600';
  return <span className={`${base} ${cls}`}>{status.replace(/_/g, ' ')}</span>;
}

export function ReplyBadge({ status }: { status: ReplyStatus }) {
  if (status === 'NONE') return <span className={`${base} bg-slate-800 text-slate-400 border-slate-700`}>NO REPLY</span>;
  const cls =
    status === 'CONVERTED'
      ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40'
      : ['INTERESTED', 'MEETING_BOOKED', 'REPLIED'].includes(status)
        ? 'bg-sky-500/15 text-sky-300 border-sky-500/35'
        : 'bg-red-500/15 text-red-300 border-red-500/35';
  return <span className={`${base} ${cls}`}>{status.replace(/_/g, ' ')}</span>;
}

export function LeadScoreBar({ score }: { score: number }) {
  const barColor = score >= 75 ? 'bg-emerald-500' : score >= 50 ? 'bg-[#FF6A00]' : 'bg-slate-500';
  return (
    <div className="flex items-center gap-2 min-w-[82px]">
      <div className="flex-1 h-1.5 bg-[#1E232B] rounded overflow-hidden border border-[#343D4C]">
        <div className={`h-full ${barColor}`} style={{ width: `${Math.min(100, Math.max(0, score))}%` }} />
      </div>
      <span className="text-xs font-semibold text-white w-7 text-right">{score}</span>
    </div>
  );
}
