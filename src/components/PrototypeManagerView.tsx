'use client';

import { useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  Code2,
  Download,
  ExternalLink,
  Eye,
  Loader2,
  Monitor,
  RefreshCw,
  Rocket,
  Save,
  Smartphone,
  Tablet,
  X,
} from 'lucide-react';
import type { Lead, Prototype } from '@/lib/types';
import { ApprovalBadge, DeploymentBadge } from './StatusBadges';

interface PrototypeManagerViewProps {
  prototypes: Prototype[];
  leads: Lead[];
  initialSlugToInspect: string | null;
  initialOpenEditor: boolean;
  onClearInitial: () => void;
  onRefresh: (toast?: string) => Promise<void>;
}

export function PrototypeManagerView({
  prototypes,
  leads,
  initialSlugToInspect,
  initialOpenEditor,
  onClearInitial,
  onRefresh,
}: PrototypeManagerViewProps) {
  const leadMap = useMemo(() => {
    const m = new Map<string, Lead>();
    leads.forEach((l) => m.set(l.id, l));
    return m;
  }, [leads]);

  const [previewProto, setPreviewProto] = useState<Prototype | null>(null);
  const [viewport, setViewport] = useState<'desktop' | 'tablet' | 'mobile'>('desktop');
  const [activePage, setActivePage] = useState('index.html');
  const [iframeKey, setIframeKey] = useState(0);

  // Code Editor state (EDIT WEBSITE)
  const [editorProto, setEditorProto] = useState<Prototype | null>(null);
  const [editorFiles, setEditorFiles] = useState<string[]>([]);
  const [editorSelectedFile, setEditorSelectedFile] = useState('index.html');
  const [editorContent, setEditorContent] = useState('');
  const [loadingFile, setLoadingFile] = useState(false);
  const [savingFile, setSavingFile] = useState(false);
  const [busySlug, setBusySlug] = useState<string | null>(null);

  useEffect(() => {
    if (!initialSlugToInspect) return;
    const found = prototypes.find((p) => p.slug === initialSlugToInspect);
    if (found) {
      if (initialOpenEditor) {
        void openEditor(found);
      } else {
        setPreviewProto(found);
        setActivePage('index.html');
        setViewport('desktop');
      }
    }
    onClearInitial();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialSlugToInspect, initialOpenEditor, prototypes]);

  async function openEditor(proto: Prototype) {
    setEditorProto(proto);
    setLoadingFile(true);
    try {
      const res = await fetch(`/api/prototypes/${proto.slug}/files?file=index.html`);
      const data = await res.json();
      setEditorFiles(data.files || []);
      setEditorSelectedFile(data.file || 'index.html');
      setEditorContent(data.content || '');
    } finally {
      setLoadingFile(false);
    }
  }

  async function loadEditorFile(slug: string, filename: string) {
    setLoadingFile(true);
    setEditorSelectedFile(filename);
    try {
      const res = await fetch(`/api/prototypes/${slug}/files?file=${encodeURIComponent(filename)}`);
      const data = await res.json();
      setEditorContent(data.content || '');
    } finally {
      setLoadingFile(false);
    }
  }

  async function saveEditorFile() {
    if (!editorProto) return;
    setSavingFile(true);
    try {
      const res = await fetch(`/api/prototypes/${editorProto.slug}/files`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ file: editorSelectedFile, content: editorContent }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to save file');
      setEditorProto(data.prototype);
      setIframeKey((k) => k + 1);
      await onRefresh(`Saved ${editorSelectedFile} & re-ran QA audit (${data.prototype.qualityCheckScore}/100).`);
    } catch (err) {
      await onRefresh(err instanceof Error ? err.message : 'Save failed');
    } finally {
      setSavingFile(false);
    }
  }

  async function runProtoAction(slug: string, action: 'approve' | 'deploy_netlify' | 'deploy_vercel' | 'regenerate') {
    setBusySlug(slug);
    try {
      const res = await fetch(`/api/prototypes/${slug}/actions`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Action failed');
      setIframeKey((k) => k + 1);
      await onRefresh(data.message || `Prototype action "${action}" completed.`);
    } catch (err) {
      await onRefresh(err instanceof Error ? err.message : 'Prototype action failed');
    } finally {
      setBusySlug(null);
    }
  }

  return (
    <div className="space-y-5">
      <div className="bg-[#252B35] border border-[#343D4C] rounded-lg p-5 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold text-white">Website Prototype Manager ({prototypes.length})</h2>
          <p className="text-xs text-[#9AA5B4] mt-0.5">
            Inspect industry-customized multi-page website concepts, verify automated QA scores, edit source HTML/CSS,
            export ZIP bundles, and approve staging deployments.
          </p>
        </div>
      </div>

      {prototypes.length === 0 ? (
        <div className="bg-[#252B35] border border-[#343D4C] rounded-lg p-12 text-center text-sm text-[#9AA5B4]">
          No website prototypes generated yet. Run the 5-Business E2E Test or trigger pipeline execution on any
          <strong className="text-white"> NO WEBSITE FOUND </strong> lead.
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          {prototypes.map((proto) => {
            const lead = leadMap.get(proto.leadId);
            const previewUrl = proto.stagingUrl || `/preview/${proto.slug}/`;
            const isBusy = busySlug === proto.slug;
            return (
              <div
                key={proto.id}
                className="bg-[#252B35] border border-[#343D4C] rounded-lg overflow-hidden flex flex-col justify-between"
              >
                {/* Live Mini Thumbnail Preview */}
                <div className="relative h-56 bg-[#14181F] border-b border-[#343D4C] overflow-hidden group">
                  <iframe
                    key={`${proto.slug}-${proto.version}-${iframeKey}`}
                    src={`/preview/${proto.slug}/index.html`}
                    title={`Preview of ${lead?.businessName || proto.slug}`}
                    className="w-[1280px] h-[800px] origin-top-left scale-[0.42] pointer-events-none border-0 bg-white"
                  />
                  <div className="absolute top-2.5 right-2.5 flex items-center gap-1.5">
                    <span className="px-2 py-0.5 rounded bg-[#1E232B]/95 border border-[#343D4C] text-[10px] font-semibold text-white">
                      v{proto.version} • {proto.pages.length} Pages
                    </span>
                    <span
                      className={`px-2 py-0.5 rounded text-[10px] font-semibold border ${
                        proto.qualityCheckStatus === 'PASSED'
                          ? 'bg-emerald-950/90 text-emerald-300 border-emerald-500/40'
                          : 'bg-amber-950/90 text-amber-300 border-amber-500/40'
                      }`}
                    >
                      QA {proto.qualityCheckScore}/100
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setPreviewProto(proto);
                      setActivePage('index.html');
                      setViewport('desktop');
                    }}
                    className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center"
                  >
                    <span className="inline-flex items-center gap-2 px-4 py-2 rounded bg-[#FF6A00] text-white text-xs font-semibold">
                      <Eye className="w-4 h-4" /> Open Interactive Multi-Device Preview
                    </span>
                  </button>
                </div>

                {/* Details */}
                <div className="p-5 space-y-3.5 flex-1 flex flex-col justify-between">
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <h3 className="text-base font-semibold text-white">{lead?.businessName || proto.slug}</h3>
                        <p className="text-xs text-[#9AA5B4] mt-0.5">
                          Theme: <span className="text-[#E2E8F0]">{proto.industryTheme}</span>
                        </p>
                      </div>
                      <div className="flex flex-col items-end gap-1">
                        <ApprovalBadge status={proto.approvalStatus} />
                        <DeploymentBadge status={proto.deploymentStatus} />
                      </div>
                    </div>

                    <div className="mt-3 p-2.5 rounded bg-[#1E232B] border border-[#2F3744] text-xs space-y-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[#9AA5B4]">Preview URL:</span>
                        <a
                          href={previewUrl}
                          target="_blank"
                          rel="noreferrer"
                          className="text-[#FF8A33] hover:underline truncate flex items-center gap-1"
                        >
                          {proto.stagingUrl || proto.localPreviewUrl}
                          <ExternalLink className="w-3 h-3 shrink-0" />
                        </a>
                      </div>
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[#9AA5B4]">Generated:</span>
                        <span className="text-[#CBD5E1]">
                          {new Date(proto.generatedAt).toLocaleString()} ({proto.generatedBy})
                        </span>
                      </div>
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[#9AA5B4]">Palette Swatch:</span>
                        <div className="flex items-center gap-1.5">
                          {[proto.designSystem.bgPrimary, proto.designSystem.inkPrimary, proto.designSystem.accent].map(
                            (hex, idx) => (
                              <span
                                key={`${hex}-${idx}`}
                                className="w-4 h-4 rounded border border-[#4A5568]"
                                style={{ backgroundColor: hex }}
                                title={hex}
                              />
                            )
                          )}
                        </div>
                      </div>
                    </div>

                    {/* QA Summary Pills */}
                    {proto.qualityCheckReport && (
                      <div className="mt-3 flex flex-wrap gap-1.5">
                        {proto.qualityCheckReport.checks.map((c) => (
                          <span
                            key={c.id}
                            title={c.detail}
                            className={`text-[10px] px-2 py-0.5 rounded border ${
                              c.passed
                                ? 'bg-emerald-500/10 text-emerald-300 border-emerald-500/30'
                                : 'bg-red-500/10 text-red-300 border-red-500/30'
                            }`}
                          >
                            {c.passed ? '✓' : '✗'} {c.label}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>

                  {/* Action Buttons */}
                  <div className="flex flex-wrap items-center gap-2 pt-3 border-t border-[#343D4C]">
                    <button
                      type="button"
                      onClick={() => {
                        setPreviewProto(proto);
                        setActivePage('index.html');
                      }}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded bg-[#2C3340] hover:bg-[#343D4C] border border-[#3E4859] text-xs font-medium text-white"
                    >
                      <Eye className="w-3.5 h-3.5" /> Inspect
                    </button>
                    <button
                      type="button"
                      onClick={() => void openEditor(proto)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded bg-[#2C3340] hover:bg-[#343D4C] border border-[#3E4859] text-xs font-medium text-white"
                    >
                      <Code2 className="w-3.5 h-3.5" /> Edit Website
                    </button>
                    <button
                      type="button"
                      onClick={() => runProtoAction(proto.slug, 'regenerate')}
                      disabled={isBusy}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded bg-[#2C3340] hover:bg-[#343D4C] border border-[#3E4859] text-xs font-medium text-white disabled:opacity-50"
                    >
                      {isBusy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <RefreshCw className="w-3.5 h-3.5" />}
                      Regenerate
                    </button>
                    {proto.approvalStatus !== 'APPROVED' ? (
                      <button
                        type="button"
                        onClick={() => runProtoAction(proto.slug, 'approve')}
                        disabled={isBusy}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded bg-[#FF6A00] hover:bg-[#E55F00] text-xs font-semibold text-white disabled:opacity-50"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" /> Approve Prototype
                      </button>
                    ) : (
                      <>
                        <button
                          type="button"
                          onClick={() => runProtoAction(proto.slug, 'deploy_netlify')}
                          disabled={isBusy}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded bg-emerald-600 hover:bg-emerald-500 text-xs font-semibold text-white disabled:opacity-50"
                        >
                          <Rocket className="w-3.5 h-3.5" /> Deploy Netlify
                        </button>
                        <button
                          type="button"
                          onClick={() => runProtoAction(proto.slug, 'deploy_vercel')}
                          disabled={isBusy}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded bg-[#2C3340] hover:bg-[#343D4C] border border-emerald-500/40 text-xs font-semibold text-emerald-300 disabled:opacity-50"
                        >
                          <Rocket className="w-3.5 h-3.5" /> Deploy Vercel
                        </button>
                      </>
                    )}
                    <a
                      href={`/api/prototypes/${proto.slug}/export`}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded bg-[#1E232B] hover:bg-[#2C3340] border border-[#343D4C] text-xs text-[#CBD5E1] ml-auto"
                    >
                      <Download className="w-3.5 h-3.5" /> ZIP
                    </a>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Full Multi-Device Responsive Preview Modal */}
      {previewProto && (
        <div className="fixed inset-0 z-50 bg-black/80 flex flex-col p-4">
          <div className="bg-[#252B35] border border-[#343D4C] rounded-t-lg px-4 py-3 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <strong className="text-sm text-white">{leadMap.get(previewProto.leadId)?.businessName || previewProto.slug}</strong>
              <div className="flex items-center gap-1 bg-[#1E232B] p-1 rounded border border-[#343D4C]">
                {previewProto.pages.map((pg) => (
                  <button
                    key={pg.filename}
                    type="button"
                    onClick={() => setActivePage(pg.filename)}
                    className={`px-2.5 py-1 rounded text-[11px] font-medium ${
                      activePage === pg.filename ? 'bg-[#FF6A00] text-white' : 'text-[#9AA5B4] hover:text-white'
                    }`}
                  >
                    {pg.navLabel}
                  </button>
                ))}
              </div>
            </div>
            <div className="flex items-center gap-2">
              <div className="flex items-center gap-1 bg-[#1E232B] p-1 rounded border border-[#343D4C]">
                <button
                  type="button"
                  onClick={() => setViewport('desktop')}
                  className={`p-1.5 rounded ${viewport === 'desktop' ? 'bg-[#FF6A00] text-white' : 'text-[#9AA5B4]'}`}
                  title="Desktop viewport"
                >
                  <Monitor className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => setViewport('tablet')}
                  className={`p-1.5 rounded ${viewport === 'tablet' ? 'bg-[#FF6A00] text-white' : 'text-[#9AA5B4]'}`}
                  title="Tablet viewport (768px)"
                >
                  <Tablet className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => setViewport('mobile')}
                  className={`p-1.5 rounded ${viewport === 'mobile' ? 'bg-[#FF6A00] text-white' : 'text-[#9AA5B4]'}`}
                  title="Mobile viewport (390px)"
                >
                  <Smartphone className="w-4 h-4" />
                </button>
              </div>
              <a
                href={`/preview/${previewProto.slug}/${activePage}`}
                target="_blank"
                rel="noreferrer"
                className="px-3 py-1.5 rounded bg-[#2C3340] border border-[#3E4859] text-xs text-white flex items-center gap-1"
              >
                New Tab <ExternalLink className="w-3.5 h-3.5" />
              </a>
              <button
                type="button"
                onClick={() => setPreviewProto(null)}
                className="p-1.5 rounded bg-[#1E232B] border border-[#343D4C] text-[#9AA5B4] hover:text-white"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>
          <div className="flex-1 bg-[#14181F] border-x border-b border-[#343D4C] rounded-b-lg flex justify-center overflow-auto p-4">
            <iframe
              key={`${previewProto.slug}-${activePage}-${iframeKey}`}
              src={`/preview/${previewProto.slug}/${activePage}`}
              title="Interactive Prototype Preview"
              className="bg-white rounded border border-[#343D4C] h-full transition-all"
              style={{
                width: viewport === 'desktop' ? '100%' : viewport === 'tablet' ? '768px' : '390px',
                minHeight: '620px',
              }}
            />
          </div>
        </div>
      )}

      {/* Inline Code & Content Editor Modal (EDIT WEBSITE) */}
      {editorProto && (
        <div className="fixed inset-0 z-50 bg-black/80 flex items-center justify-center p-4">
          <div className="w-full max-w-5xl h-[85vh] bg-[#1E232B] border border-[#343D4C] rounded-lg flex flex-col overflow-hidden">
            <div className="bg-[#252B35] border-b border-[#343D4C] px-5 py-3 flex items-center justify-between">
              <div>
                <h3 className="text-sm font-semibold text-white">
                  Edit Website Prototype — {leadMap.get(editorProto.leadId)?.businessName || editorProto.slug}
                </h3>
                <p className="text-[11px] text-[#9AA5B4]">
                  Saving automatically updates the live preview and re-runs the Quality Check audit.
                </p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={saveEditorFile}
                  disabled={savingFile || loadingFile}
                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded bg-[#FF6A00] hover:bg-[#E55F00] text-white text-xs font-semibold disabled:opacity-50"
                >
                  {savingFile ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
                  Save &amp; Re-Audit
                </button>
                <button
                  type="button"
                  onClick={() => setEditorProto(null)}
                  className="p-1.5 rounded bg-[#1E232B] border border-[#343D4C] text-[#9AA5B4] hover:text-white"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>
            <div className="flex-1 flex overflow-hidden">
              <aside className="w-52 bg-[#252B35] border-r border-[#343D4C] p-3 overflow-y-auto space-y-1">
                <div className="text-[10px] font-semibold uppercase tracking-wider text-[#9AA5B4] px-2 pb-1">
                  Generated Files
                </div>
                {editorFiles.map((f) => (
                  <button
                    key={f}
                    type="button"
                    onClick={() => void loadEditorFile(editorProto.slug, f)}
                    className={`w-full text-left px-2.5 py-1.5 rounded text-xs font-mono truncate ${
                      editorSelectedFile === f
                        ? 'bg-[#FF6A00] text-white font-semibold'
                        : 'text-[#CBD5E1] hover:bg-[#2C3340]'
                    }`}
                  >
                    {f}
                  </button>
                ))}
              </aside>
              <div className="flex-1 flex flex-col bg-[#161A20]">
                {loadingFile ? (
                  <div className="flex-1 flex items-center justify-center text-xs text-[#9AA5B4]">
                    <Loader2 className="w-4 h-4 animate-spin mr-2" /> Loading {editorSelectedFile}...
                  </div>
                ) : (
                  <textarea
                    value={editorContent}
                    onChange={(e) => setEditorContent(e.target.value)}
                    spellCheck={false}
                    className="flex-1 w-full p-4 bg-[#161A20] text-[#E2E8F0] font-mono text-xs leading-relaxed focus:outline-none resize-none"
                  />
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
