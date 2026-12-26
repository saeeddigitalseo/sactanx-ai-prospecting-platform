import fs from 'node:fs';
import path from 'node:path';
import JSZip from 'jszip';
import { getAppConfig } from '../config';
import { getGeneratedSitesDir, getPrototypeById, logActivity, upsertPrototype } from '../db';
import { runPrototypeQualityAudit } from '../generator/qualityCheck';
import { syncDraftEmailForLead } from '../outreach';
import type { Prototype } from '../types';

export function getPrototypeSiteDir(slug: string): string {
  const safeSlug = slug.replace(/[^a-z0-9-]/gi, '');
  return path.join(getGeneratedSitesDir(), safeSlug);
}

export function listPrototypeFiles(slug: string): string[] {
  const dir = getPrototypeSiteDir(slug);
  if (!fs.existsSync(dir)) return [];
  return fs.readdirSync(dir).filter((f) => fs.statSync(path.join(dir, f)).isFile());
}

export function readPrototypeFile(slug: string, filename: string): string | null {
  const safeFile = path.basename(filename);
  const fullPath = path.join(getPrototypeSiteDir(slug), safeFile);
  if (!fs.existsSync(fullPath)) return null;
  return fs.readFileSync(fullPath, 'utf8');
}

export function updatePrototypeFile(prototypeId: string, filename: string, content: string): Prototype | null {
  const proto = getPrototypeById(prototypeId);
  if (!proto) return null;
  const safeFile = path.basename(filename);
  const dir = getPrototypeSiteDir(proto.slug);
  if (!fs.existsSync(dir)) return null;

  fs.writeFileSync(path.join(dir, safeFile), content, 'utf8');
  const qa = runPrototypeQualityAudit(dir, proto.pages);

  const updated = upsertPrototype({
    ...proto,
    qualityCheckStatus: qa.passed ? 'PASSED' : 'NEEDS_FIX',
    qualityCheckScore: qa.score,
    qualityCheckReport: qa,
  });

  logActivity(proto.leadId, 'PROTOTYPE_EDITED', `Edited ${safeFile} in prototype "${proto.slug}" (QA re-audit: ${qa.score}/100)`, {
    slug: proto.slug,
    filename: safeFile,
    qaScore: qa.score,
  });

  return updated;
}

export async function buildPrototypeZipBuffer(slug: string): Promise<Buffer> {
  const dir = getPrototypeSiteDir(slug);
  if (!fs.existsSync(dir)) {
    throw new Error(`Prototype directory not found for slug "${slug}"`);
  }
  const zip = new JSZip();
  for (const filename of listPrototypeFiles(slug)) {
    zip.file(filename, fs.readFileSync(path.join(dir, filename)));
  }
  return zip.generateAsync({ type: 'nodebuffer', compression: 'DEFLATE' });
}

export function approvePrototypeForDeployment(prototypeId: string): Prototype {
  const proto = getPrototypeById(prototypeId);
  if (!proto) throw new Error('Prototype not found');
  if (proto.qualityCheckStatus !== 'PASSED') {
    throw new Error(`Prototype QA check must pass before approval (current score: ${proto.qualityCheckScore}/100).`);
  }
  const updated = upsertPrototype({
    ...proto,
    approvalStatus: 'APPROVED',
    deploymentStatus: proto.stagingUrl ? 'DEPLOYED_STAGING' : 'DEPLOY_APPROVED',
  });
  logActivity(proto.leadId, 'PROTOTYPE_APPROVED', `Approved prototype "${proto.slug}" for staging deployment & outreach`, {
    slug: proto.slug,
  });
  return updated;
}

/**
 * Deploy an approved prototype to an isolated staging subdomain on Netlify (never client's domain).
 * Strictly enforces human approval gate before making publicly accessible.
 */
export async function deployPrototypeToStaging(
  prototypeId: string,
  provider: 'netlify' | 'vercel' = 'netlify'
): Promise<{ prototype: Prototype; deployedExternally: boolean; message: string }> {
  const proto = getPrototypeById(prototypeId);
  if (!proto) throw new Error('Prototype not found');

  if (proto.approvalStatus !== 'APPROVED') {
    throw new Error(
      'Deployment blocked: prototype must be explicitly APPROVED by a human reviewer before external staging deployment.'
    );
  }

  const cfg = getAppConfig();

  if (provider === 'netlify') {
    if (!cfg.netlifyAuthToken) {
      return {
        prototype: proto,
        deployedExternally: false,
        message:
          'NETLIFY_AUTH_TOKEN is not set in .env.local. Prototype remains live on isolated local preview URL (' +
          proto.localPreviewUrl +
          ') and can be exported as a ZIP bundle for manual Netlify Drop upload.',
      };
    }

    const zipBuf = await buildPrototypeZipBuffer(proto.slug);
    const siteName = `sactanx-demo-${proto.slug}`.slice(0, 58);

    // Create or find isolated demo staging site on Netlify
    const createRes = await fetch(
      cfg.netlifyAccountSlug
        ? `https://api.netlify.com/api/v1/${encodeURIComponent(cfg.netlifyAccountSlug)}/sites`
        : 'https://api.netlify.com/api/v1/sites',
      {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${cfg.netlifyAuthToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ name: siteName }),
      }
    );

    if (!createRes.ok) {
      const errTxt = await createRes.text();
      return {
        prototype: proto,
        deployedExternally: false,
        message: `Netlify site provisioning returned HTTP ${createRes.status}: ${errTxt.slice(0, 200)}`,
      };
    }

    const siteData = (await createRes.json()) as { id: string; ssl_url?: string; url?: string };
    const deployRes = await fetch(`https://api.netlify.com/api/v1/sites/${siteData.id}/deploys`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${cfg.netlifyAuthToken}`,
        'Content-Type': 'application/zip',
      },
      body: new Uint8Array(zipBuf),
    });

    if (!deployRes.ok) {
      const errTxt = await deployRes.text();
      return {
        prototype: proto,
        deployedExternally: false,
        message: `Netlify ZIP deploy failed (HTTP ${deployRes.status}): ${errTxt.slice(0, 200)}`,
      };
    }

    const deployData = (await deployRes.json()) as { ssl_url?: string; deploy_ssl_url?: string };
    const stagingUrl = deployData.ssl_url || deployData.deploy_ssl_url || siteData.ssl_url || siteData.url || proto.localPreviewUrl;

    const updated = upsertPrototype({
      ...proto,
      deploymentStatus: 'DEPLOYED_STAGING',
      stagingUrl,
      deploymentProvider: 'Netlify Staging',
    });
    syncDraftEmailForLead(proto.leadId);

    logActivity(proto.leadId, 'PROTOTYPE_DEPLOYED', `Deployed prototype "${proto.slug}" to Netlify staging (${stagingUrl})`, {
      stagingUrl,
      provider: 'Netlify',
    });

    return {
      prototype: updated,
      deployedExternally: true,
      message: `Successfully deployed isolated staging preview to ${stagingUrl}`,
    };
  }

  // Vercel adapter stub when token missing
  if (!cfg.vercelToken) {
    return {
      prototype: proto,
      deployedExternally: false,
      message:
        'VERCEL_TOKEN is not set in .env.local. Prototype remains live on isolated local preview URL (' +
        proto.localPreviewUrl +
        ').',
    };
  }

  // Vercel static files deployment via v13/deployments
  const files = listPrototypeFiles(proto.slug).map((file) => ({
    file,
    data: readPrototypeFile(proto.slug, file) || '',
  }));

  const vUrl = cfg.vercelTeamId
    ? `https://api.vercel.com/v13/deployments?teamId=${encodeURIComponent(cfg.vercelTeamId)}`
    : 'https://api.vercel.com/v13/deployments';

  const vRes = await fetch(vUrl, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${cfg.vercelToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      name: `sactanx-demo-${proto.slug}`.slice(0, 58),
      files,
      projectSettings: { framework: null },
    }),
  });

  if (!vRes.ok) {
    const errTxt = await vRes.text();
    return {
      prototype: proto,
      deployedExternally: false,
      message: `Vercel deploy failed (HTTP ${vRes.status}): ${errTxt.slice(0, 200)}`,
    };
  }

  const vData = (await vRes.json()) as { url?: string };
  const stagingUrl = vData.url ? `https://${vData.url}` : proto.localPreviewUrl;
  const updated = upsertPrototype({
    ...proto,
    deploymentStatus: 'DEPLOYED_STAGING',
    stagingUrl,
    deploymentProvider: 'Vercel Staging',
  });
  syncDraftEmailForLead(proto.leadId);
  logActivity(proto.leadId, 'PROTOTYPE_DEPLOYED', `Deployed prototype "${proto.slug}" to Vercel staging (${stagingUrl})`, {
    stagingUrl,
    provider: 'Vercel',
  });
  return {
    prototype: updated,
    deployedExternally: true,
    message: `Successfully deployed isolated staging preview to ${stagingUrl}`,
  };
}
