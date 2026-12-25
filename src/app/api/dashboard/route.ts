import { NextResponse } from 'next/server';
import { getIntegrationsStatus } from '@/lib/config';
import {
  getDashboardMetrics,
  listActivityLogs,
  listCampaigns,
  listEmails,
  listLeads,
  listPrototypes,
  listSuppressionEntries,
} from '@/lib/db';

export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    return NextResponse.json({
      metrics: getDashboardMetrics(),
      campaigns: listCampaigns(),
      leads: listLeads(),
      prototypes: listPrototypes(),
      emails: listEmails(),
      suppressionList: listSuppressionEntries(),
      activityLogs: listActivityLogs(50),
      integrations: getIntegrationsStatus(),
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Failed to load dashboard data' },
      { status: 500 }
    );
  }
}
