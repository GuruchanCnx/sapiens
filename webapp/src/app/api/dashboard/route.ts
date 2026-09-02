import { json, booleanParam, route, numberParam } from '@/lib/api';
import { requireUser } from '@/lib/authz';
import { activityFeed, dashboardFor, operationalReport, unreadCount } from '@/services/workspace';
import { listContactMessages } from '@/services/people';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/**
 * GET /api/dashboard — the numbers behind the workspace home page.
 *
 * `?report=1` adds the operational report (load, throughput, funnel). Both views are
 * role-scoped: a client asking for the report is refused, and every count is computed
 * through the same row-scope predicate the pages use.
 */
export const GET = route(async (request) => {
  const actor = await requireUser();
  const query = Object.fromEntries(new URL(request.url).searchParams.entries());
  const data = dashboardFor(actor);

  return json({
    ok: true,
    generatedAt: new Date().toISOString(),
    role: actor.role,
    metrics: data.metrics,
    statuses: data.statuses,
    dueSoon: data.dueSoon,
    myWork: data.myWork,
    upcoming: data.upcoming,
    quotePipeline: data.quotePipeline,
    unreadNotifications: unreadCount(actor),
    activity: activityFeed(actor, numberParam(query, 'activity') ?? 12),
    ...(booleanParam(query, 'report') && actor.role !== 'client'
      ? {
          report: operationalReport(actor),
          enquiries: actor.role === 'admin' ? listContactMessages(5) : undefined,
          staffView: requireStaffScopes(actor.role),
        }
      : {}),
  });
});

function requireStaffScopes(role: string) {
  // Reporting is internal; the flag exists so clients can see the boundary in a response.
  return { reportingVisible: role !== 'client' };
}
