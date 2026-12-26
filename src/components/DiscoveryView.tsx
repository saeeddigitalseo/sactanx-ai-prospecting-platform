'use client';

import { useState } from 'react';
import { Compass, Loader2, Play, PlusCircle, Search } from 'lucide-react';
import { SACTANX_SERVICES, type Campaign } from '@/lib/types';

interface DiscoveryViewProps {
  campaigns: Campaign[];
  onDiscoveryComplete: (message: string) => Promise<void>;
}

type SourceId = 'openstreetmap' | 'google_places' | 'yelp' | 'bing_places' | 'sample_suite';

const MARKET_PRESETS = [
  { label: 'Rawalpindi, PK (Real Estate)', country: 'Pakistan', city: 'Rawalpindi', industry: 'Real Estate', category: 'Residential & Commercial Property', target: 50 },
  { label: 'Islamabad, PK (Restaurant)', country: 'Pakistan', city: 'Islamabad', industry: 'Restaurant', category: 'Family Dining & BBQ', target: 30 },
  { label: 'Lahore, PK (Dental)', country: 'Pakistan', city: 'Lahore', industry: 'Dental Clinic', category: 'Dental & Orthodontic Clinic', target: 30 },
  { label: 'Karachi, PK (Auto Care)', country: 'Pakistan', city: 'Karachi', industry: 'Automotive', category: 'Auto Workshop & Diagnostics', target: 30 },
  { label: 'Dubai, UAE (Real Estate)', country: 'United Arab Emirates', city: 'Dubai', industry: 'Real Estate', category: 'Property Brokerage', target: 40 },
  { label: 'London, UK (Real Estate)', country: 'United Kingdom', city: 'London', industry: 'Real Estate', category: 'Estate Agency', target: 30 },
  { label: 'Berlin, DE (Dental)', country: 'Germany', city: 'Berlin', industry: 'Dental Clinic', category: 'Dental Practice', target: 30 },
  { label: 'New York, US (Legal)', country: 'United States', city: 'New York', industry: 'Legal & Tax Advisory', category: 'Accounting & Legal Services', target: 30 },
];

export function DiscoveryView({ campaigns, onDiscoveryComplete }: DiscoveryViewProps) {
  const [campaignName, setCampaignName] = useState('Rawalpindi Real Estate — Website Prospects');
  const [country, setCountry] = useState('Pakistan');
  const [city, setCity] = useState('Rawalpindi');
  const [industry, setIndustry] = useState('Real Estate');
  const [businessCategory, setBusinessCategory] = useState('Residential & Commercial Property');
  const [targetLeads, setTargetLeads] = useState(50);
  const [preferredService, setPreferredService] = useState<string>('Website Design & Development');
  const [businessSize, setBusinessSize] = useState('SMB (1–25 staff)');
  const [sources, setSources] = useState<SourceId[]>(['openstreetmap', 'google_places']);
  const [autoRunPipeline, setAutoRunPipeline] = useState(true);
  const [includeControlBusiness, setIncludeControlBusiness] = useState(true);
  const [submitting, setSubmitting] = useState(false);

  // Manual public business intake (LinkedIn, Facebook, Yellow Pages, Industry Directories)
  const [showManual, setShowManual] = useState(false);
  const [mName, setMName] = useState('');
  const [mOwner, setMOwner] = useState('');
  const [mIndustry, setMIndustry] = useState('Real Estate');
  const [mCountry, setMCountry] = useState('Pakistan');
  const [mCity, setMCity] = useState('Rawalpindi');
  const [mArea, setMArea] = useState('');
  const [mPhone, setMPhone] = useState('');
  const [mEmail, setMEmail] = useState('');
  const [mSocialUrl, setMSocialUrl] = useState('');
  const [mSource, setMSource] = useState('Google Business Profile / Facebook Directory');
  const [mDesc, setMDesc] = useState('');
  const [manualBusy, setManualBusy] = useState(false);

  const [lastResult, setLastResult] = useState<{
    insertedCount: number;
    duplicatesSkipped: number;
    sourceResults: Array<{ source: string; status: string; foundCount: number; message: string }>;
    pipelineResults: Array<{
      businessName: string;
      websiteStatus: string;
      emailStatus: string;
      prototypeSlug: string | null;
      qaScore: number | null;
      gatedReason: string | null;
    }>;
  } | null>(null);
  const [error, setError] = useState<string | null>(null);

  function applyPreset(preset: (typeof MARKET_PRESETS)[number]) {
    setCountry(preset.country);
    setCity(preset.city);
    setIndustry(preset.industry);
    setBusinessCategory(preset.category);
    setTargetLeads(preset.target);
    setCampaignName(`${preset.city} ${preset.industry} — Website Prospects`);
  }

  function toggleSource(id: SourceId) {
    setSources((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!sources.length) {
      setError('Select at least one business discovery source.');
      return;
    }
    setSubmitting(true);
    setError(null);
    setLastResult(null);
    try {
      const res = await fetch('/api/campaigns/discover', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          campaignName,
          country,
          city,
          industry,
          businessCategory,
          targetLeads: Number(targetLeads),
          preferredService,
          businessSize,
          sources,
          includeControlBusiness,
          autoRunPipeline,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Discovery failed');
      setLastResult(data);
      await onDiscoveryComplete(
        `Campaign "${data.campaign.name}" discovered ${data.insertedCount} new business(es) (${data.duplicatesSkipped} duplicate(s) skipped).`
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Discovery failed');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleManualSubmit(e: React.FormEvent) {
    e.preventDefault();
    setManualBusy(true);
    setError(null);
    try {
      const socialLower = mSocialUrl.toLowerCase();
      const res = await fetch('/api/leads/manual', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          businessName: mName,
          ownerName: mOwner || null,
          industry: mIndustry,
          businessCategory: mIndustry,
          country: mCountry,
          city: mCity,
          area: mArea || null,
          phone: mPhone || null,
          email: mEmail || null,
          linkedinUrl: socialLower.includes('linkedin.com') ? mSocialUrl : null,
          facebookUrl: socialLower.includes('facebook.com') ? mSocialUrl : null,
          instagramUrl: socialLower.includes('instagram.com') ? mSocialUrl : null,
          websiteUrlFound:
            mSocialUrl && !/(linkedin|facebook|instagram)\.com/.test(socialLower) ? mSocialUrl : null,
          description: mDesc || null,
          sourceName: mSource,
          recommendedService: preferredService,
          autoRunPipeline: true,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Manual lead entry failed');
      setMName('');
      setMOwner('');
      setMArea('');
      setMPhone('');
      setMEmail('');
      setMSocialUrl('');
      setMDesc('');
      setShowManual(false);
      await onDiscoveryComplete(
        data.pipelineResult?.gatedReason
          ? `Added "${data.lead.businessName}" — ${data.pipelineResult.gatedReason}`
          : `Added "${data.lead.businessName}" & completed detection, research, prototype, and approval draft.`
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Manual lead entry failed');
    } finally {
      setManualBusy(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="bg-[#252B35] border border-[#343D4C] rounded-lg p-6">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <div className="flex items-center gap-2 text-[#FF6A00] text-xs font-semibold uppercase tracking-wider mb-1">
              <Compass className="w-4 h-4" /> Multi-Source Business Discovery Engine
            </div>
            <h2 className="text-xl font-semibold text-white">Configure Prospecting Campaign</h2>
            <p className="text-sm text-[#9AA5B4] mt-1">
              Query permitted public directories and official APIs, deduplicate records, verify website status via
              6-step detection, and run the research + prototype pipeline exclusively on NO WEBSITE FOUND leads.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setShowManual((v) => !v)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-md bg-[#2C3340] hover:bg-[#343D4C] border border-[#3E4859] text-xs font-semibold text-white"
          >
            <PlusCircle className="w-4 h-4 text-[#FF6A00]" />
            {showManual ? 'Hide Manual Entry' : 'Add Business Manually'}
          </button>
        </div>

        {showManual && (
          <form onSubmit={handleManualSubmit} className="mt-5 p-4 rounded-lg bg-[#1E232B] border border-[#FF6A00]/50 space-y-3.5">
            <div className="text-xs font-semibold text-[#FF6A00] uppercase tracking-wider">
              Add Public Business Record (LinkedIn, Facebook, Yellow Pages, Local Directory)
            </div>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              <input
                type="text"
                required
                value={mName}
                onChange={(e) => setMName(e.target.value)}
                placeholder="Business Name (e.g. Aamir Awan Real Estate)"
                className="px-3 py-2 rounded bg-[#252B35] border border-[#343D4C] text-xs text-white"
              />
              <input
                type="text"
                value={mOwner}
                onChange={(e) => setMOwner(e.target.value)}
                placeholder="Owner / Contact Name (optional, never invent)"
                className="px-3 py-2 rounded bg-[#252B35] border border-[#343D4C] text-xs text-white"
              />
              <input
                type="text"
                required
                value={mIndustry}
                onChange={(e) => setMIndustry(e.target.value)}
                placeholder="Industry (Real Estate, Restaurant, Dental...)"
                className="px-3 py-2 rounded bg-[#252B35] border border-[#343D4C] text-xs text-white"
              />
              <input
                type="text"
                required
                value={mCountry}
                onChange={(e) => setMCountry(e.target.value)}
                placeholder="Country (e.g. Pakistan)"
                className="px-3 py-2 rounded bg-[#252B35] border border-[#343D4C] text-xs text-white"
              />
              <input
                type="text"
                required
                value={mCity}
                onChange={(e) => setMCity(e.target.value)}
                placeholder="City (e.g. Rawalpindi)"
                className="px-3 py-2 rounded bg-[#252B35] border border-[#343D4C] text-xs text-white"
              />
              <input
                type="text"
                value={mArea}
                onChange={(e) => setMArea(e.target.value)}
                placeholder="Area / Neighborhood (e.g. Bahria Safari Valley)"
                className="px-3 py-2 rounded bg-[#252B35] border border-[#343D4C] text-xs text-white"
              />
              <input
                type="text"
                value={mPhone}
                onChange={(e) => setMPhone(e.target.value)}
                placeholder="Public Phone / WhatsApp"
                className="px-3 py-2 rounded bg-[#252B35] border border-[#343D4C] text-xs text-white"
              />
              <input
                type="email"
                value={mEmail}
                onChange={(e) => setMEmail(e.target.value)}
                placeholder="Public Business Email (optional)"
                className="px-3 py-2 rounded bg-[#252B35] border border-[#343D4C] text-xs text-white"
              />
              <input
                type="url"
                value={mSocialUrl}
                onChange={(e) => setMSocialUrl(e.target.value)}
                placeholder="Facebook / LinkedIn / Instagram / Listed URL"
                className="px-3 py-2 rounded bg-[#252B35] border border-[#343D4C] text-xs text-white"
              />
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <input
                type="text"
                value={mDesc}
                onChange={(e) => setMDesc(e.target.value)}
                placeholder="Verified public business description (optional)"
                className="px-3 py-2 rounded bg-[#252B35] border border-[#343D4C] text-xs text-white"
              />
              <input
                type="text"
                value={mSource}
                onChange={(e) => setMSource(e.target.value)}
                placeholder="Data Source (for provenance audit trail)"
                className="px-3 py-2 rounded bg-[#252B35] border border-[#343D4C] text-xs text-white"
              />
            </div>
            <div className="flex justify-end">
              <button
                type="submit"
                disabled={manualBusy}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded bg-[#FF6A00] hover:bg-[#E55F00] text-white text-xs font-semibold disabled:opacity-50"
              >
                {manualBusy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <PlusCircle className="w-3.5 h-3.5" />}
                {manualBusy ? 'Verifying & Generating...' : 'Save Business & Run Pipeline'}
              </button>
            </div>
          </form>
        )}

        <form onSubmit={handleSubmit} className="mt-6 space-y-5">
          <div>
            <label className="block text-xs font-medium text-[#9AA5B4] mb-2">
              Quick Target Market Presets (Pakistan &amp; Global)
            </label>
            <div className="flex flex-wrap gap-2">
              {MARKET_PRESETS.map((p) => (
                <button
                  key={p.label}
                  type="button"
                  onClick={() => applyPreset(p)}
                  className={`px-3 py-1.5 rounded text-xs font-medium border transition-colors ${
                    city === p.city && country === p.country && industry === p.industry
                      ? 'bg-[#FF6A00]/20 border-[#FF6A00] text-white'
                      : 'bg-[#1E232B] border-[#343D4C] text-[#CBD5E1] hover:border-[#FF6A00]/60'
                  }`}
                >
                  {p.label}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-medium text-[#9AA5B4] mb-1.5">Campaign Name</label>
              <input
                type="text"
                value={campaignName}
                onChange={(e) => setCampaignName(e.target.value)}
                className="w-full px-3 py-2 rounded bg-[#1E232B] border border-[#343D4C] text-sm text-white focus:outline-none focus:border-[#FF6A00]"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#9AA5B4] mb-1.5">Country</label>
              <input
                type="text"
                value={country}
                onChange={(e) => setCountry(e.target.value)}
                required
                className="w-full px-3 py-2 rounded bg-[#1E232B] border border-[#343D4C] text-sm text-white focus:outline-none focus:border-[#FF6A00]"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#9AA5B4] mb-1.5">City</label>
              <input
                type="text"
                value={city}
                onChange={(e) => setCity(e.target.value)}
                required
                className="w-full px-3 py-2 rounded bg-[#1E232B] border border-[#343D4C] text-sm text-white focus:outline-none focus:border-[#FF6A00]"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
            <div>
              <label className="block text-xs font-medium text-[#9AA5B4] mb-1.5">Industry</label>
              <input
                type="text"
                value={industry}
                onChange={(e) => setIndustry(e.target.value)}
                required
                placeholder="e.g. Real Estate, Restaurant, Dental Clinic"
                className="w-full px-3 py-2 rounded bg-[#1E232B] border border-[#343D4C] text-sm text-white focus:outline-none focus:border-[#FF6A00]"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#9AA5B4] mb-1.5">Business Category</label>
              <input
                type="text"
                value={businessCategory}
                onChange={(e) => setBusinessCategory(e.target.value)}
                className="w-full px-3 py-2 rounded bg-[#1E232B] border border-[#343D4C] text-sm text-white focus:outline-none focus:border-[#FF6A00]"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#9AA5B4] mb-1.5">Target Number of Leads</label>
              <input
                type="number"
                min={1}
                max={100}
                value={targetLeads}
                onChange={(e) => setTargetLeads(Number(e.target.value))}
                className="w-full px-3 py-2 rounded bg-[#1E232B] border border-[#343D4C] text-sm text-white focus:outline-none focus:border-[#FF6A00]"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#9AA5B4] mb-1.5">Business Size</label>
              <select
                value={businessSize}
                onChange={(e) => setBusinessSize(e.target.value)}
                className="w-full px-3 py-2 rounded bg-[#1E232B] border border-[#343D4C] text-sm text-white focus:outline-none focus:border-[#FF6A00]"
              >
                <option>Micro / Solo (1–5)</option>
                <option>SMB (1–25 staff)</option>
                <option>Mid-Market (26–100)</option>
                <option>Any Local Business</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-[#9AA5B4] mb-1.5">Preferred SactanX Service to Sell</label>
              <select
                value={preferredService}
                onChange={(e) => setPreferredService(e.target.value)}
                className="w-full px-3 py-2 rounded bg-[#1E232B] border border-[#343D4C] text-sm text-white focus:outline-none focus:border-[#FF6A00]"
              >
                {SACTANX_SERVICES.map((srv) => (
                  <option key={srv} value={srv}>
                    {srv}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-[#9AA5B4] mb-1.5">Legitimate Discovery Sources</label>
              <div className="flex flex-wrap gap-2">
                {[
                  { id: 'openstreetmap' as SourceId, label: 'OpenStreetMap (Live Free)' },
                  { id: 'google_places' as SourceId, label: 'Google Places API' },
                  { id: 'yelp' as SourceId, label: 'Yelp Fusion API' },
                  { id: 'bing_places' as SourceId, label: 'Bing Places API' },
                  { id: 'sample_suite' as SourceId, label: '5-Business Verification Suite' },
                ].map((s) => {
                  const active = sources.includes(s.id);
                  return (
                    <button
                      key={s.id}
                      type="button"
                      onClick={() => toggleSource(s.id)}
                      className={`px-3 py-1.5 rounded text-xs font-medium border transition-colors ${
                        active
                          ? 'bg-[#FF6A00]/20 border-[#FF6A00] text-white'
                          : 'bg-[#1E232B] border-[#343D4C] text-[#9AA5B4] hover:text-white'
                      }`}
                    >
                      {s.label}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-4 pt-2 border-t border-[#343D4C]">
            <div className="flex flex-wrap items-center gap-5">
              <label className="inline-flex items-center gap-2 text-xs text-[#E2E8F0] cursor-pointer">
                <input
                  type="checkbox"
                  checked={autoRunPipeline}
                  onChange={(e) => setAutoRunPipeline(e.target.checked)}
                  className="accent-[#FF6A00]"
                />
                Auto-run 6-Step Detection + Research + Prototype + Draft Email (capped at first 10 leads for QA)
              </label>
              {sources.includes('sample_suite') && (
                <label className="inline-flex items-center gap-2 text-xs text-[#9AA5B4] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={includeControlBusiness}
                    onChange={(e) => setIncludeControlBusiness(e.target.checked)}
                    className="accent-[#FF6A00]"
                  />
                  Include 1 existing-website control business (proves Detection Gate)
                </label>
              )}
            </div>
            <button
              type="submit"
              disabled={submitting}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-md bg-[#FF6A00] hover:bg-[#E55F00] disabled:opacity-50 text-white text-sm font-semibold"
            >
              {submitting ? <Loader2 className="w-4 h-4 animate-spin" /> : <Search className="w-4 h-4" />}
              {submitting ? 'Discovering & Verifying...' : 'Launch Discovery Campaign'}
            </button>
          </div>
        </form>

        {error && (
          <div className="mt-4 p-3 rounded bg-red-500/15 border border-red-500/40 text-xs text-red-200">{error}</div>
        )}

        {lastResult && (
          <div className="mt-5 p-4 rounded bg-[#1E232B] border border-[#343D4C] space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold text-white">Discovery Execution Report</h3>
              <span className="text-xs text-[#FF6A00] font-semibold">
                +{lastResult.insertedCount} new • {lastResult.duplicatesSkipped} duplicates skipped
              </span>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
              {lastResult.sourceResults.map((sr) => (
                <div key={sr.source} className="p-3 rounded bg-[#252B35] border border-[#343D4C] text-xs">
                  <div className="flex items-center justify-between font-semibold text-white">
                    <span>{sr.source}</span>
                    <span
                      className={
                        sr.status === 'ok'
                          ? 'text-emerald-400'
                          : sr.status === 'unconfigured'
                            ? 'text-amber-400'
                            : 'text-red-400'
                      }
                    >
                      {sr.status.toUpperCase()} ({sr.foundCount})
                    </span>
                  </div>
                  <p className="text-[#9AA5B4] mt-1">{sr.message}</p>
                </div>
              ))}
            </div>
            {lastResult.pipelineResults.length > 0 && (
              <div className="pt-2 border-t border-[#2F3744]">
                <p className="text-xs font-semibold text-[#9AA5B4] mb-2">Pipeline Qualification Results:</p>
                <div className="space-y-1.5">
                  {lastResult.pipelineResults.map((pr) => (
                    <div key={pr.businessName} className="text-xs flex flex-wrap items-center justify-between gap-2 bg-[#252B35] px-3 py-2 rounded">
                      <span className="font-medium text-white">{pr.businessName}</span>
                      <span className="text-[#9AA5B4]">
                        Website: <strong className="text-white">{pr.websiteStatus}</strong> • Email:{' '}
                        <strong className="text-white">{pr.emailStatus}</strong>
                        {pr.prototypeSlug ? ` • Prototype QA: ${pr.qaScore}/100` : pr.gatedReason ? ` • ${pr.gatedReason}` : ''}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Campaign History */}
      <div className="bg-[#252B35] border border-[#343D4C] rounded-lg p-5">
        <h3 className="text-sm font-semibold text-white mb-3 flex items-center gap-2">
          <Play className="w-4 h-4 text-[#FF6A00]" /> Recent Discovery Campaigns ({campaigns.length})
        </h3>
        {campaigns.length === 0 ? (
          <p className="text-xs text-[#9AA5B4]">No campaigns launched yet.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-[#343D4C] text-[#9AA5B4]">
                  <th className="py-2.5 pr-4">Campaign</th>
                  <th className="py-2.5 pr-4">Market</th>
                  <th className="py-2.5 pr-4">Industry</th>
                  <th className="py-2.5 pr-4">Service Focus</th>
                  <th className="py-2.5 pr-4">Sources</th>
                  <th className="py-2.5">Created</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#2F3744]">
                {campaigns.map((c) => (
                  <tr key={c.id}>
                    <td className="py-2.5 pr-4 font-medium text-white">{c.name}</td>
                    <td className="py-2.5 pr-4 text-[#CBD5E1]">
                      {c.city}, {c.country}
                    </td>
                    <td className="py-2.5 pr-4 text-[#CBD5E1]">{c.industry}</td>
                    <td className="py-2.5 pr-4 text-[#FF8A33]">{c.preferredService}</td>
                    <td className="py-2.5 pr-4 text-[#9AA5B4]">{c.sources.join(', ')}</td>
                    <td className="py-2.5 text-[#9AA5B4]">{new Date(c.createdAt).toLocaleDateString()}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
