import { addToSuppressionList } from '@/lib/db';
import { verifyUnsubscribeToken } from '@/lib/outreach';

export const dynamic = 'force-dynamic';

export default async function UnsubscribePage({
  searchParams,
}: {
  searchParams: Promise<{ email?: string; token?: string }>;
}) {
  const params = await searchParams;
  const email = params.email?.trim() || '';
  const token = params.token?.trim() || '';

  let status: 'success' | 'invalid' | 'missing' = 'missing';
  if (email && token) {
    if (verifyUnsubscribeToken(email, token)) {
      addToSuppressionList(email, 'Recipient clicked one-click unsubscribe link', 'UNSUBSCRIBE_LINK');
      status = 'success';
    } else {
      status = 'invalid';
    }
  }

  return (
    <main className="min-h-screen bg-[#1E232B] text-white flex items-center justify-center p-6">
      <div className="max-w-lg w-full bg-[#252B35] border border-[#343D4C] rounded-lg p-8">
        <div className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-widest text-[#FF6A00] mb-3">
          SactanX Outreach Compliance
        </div>
        {status === 'success' ? (
          <>
            <h1 className="text-2xl font-semibold mb-3">You have been unsubscribed</h1>
            <p className="text-[#9AA5B4] text-sm leading-relaxed mb-4">
              <strong className="text-white">{email}</strong> has been added immediately to the SactanX suppression list.
              All pending follow-ups have been cancelled and you will not receive further outreach emails from us.
            </p>
          </>
        ) : status === 'invalid' ? (
          <>
            <h1 className="text-2xl font-semibold mb-3">Invalid unsubscribe token</h1>
            <p className="text-[#9AA5B4] text-sm leading-relaxed">
              This opt-out link could not be verified. Please reply directly to the sender email with &quot;Unsubscribe&quot;
              and our team will immediately suppress your address.
            </p>
          </>
        ) : (
          <>
            <h1 className="text-2xl font-semibold mb-3">Email Opt-Out Preference</h1>
            <p className="text-[#9AA5B4] text-sm leading-relaxed">
              Use the personalized unsubscribe link included in any SactanX outreach email to opt out immediately.
            </p>
          </>
        )}
      </div>
    </main>
  );
}
