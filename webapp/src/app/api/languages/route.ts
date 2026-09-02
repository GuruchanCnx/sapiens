import { json, route } from '@/lib/api';
import { listLanguages } from '@/services/people';
import { LANGUAGE_CATEGORY_LABELS } from '@/lib/domain';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/** GET /api/languages — public language catalogue, grouped the way the site presents it. */
export const GET = route(async () => {
  const rows = listLanguages();
  const grouped = Object.groupBy(rows, (row) => row.category);
  return json({
    ok: true,
    count: rows.length,
    groups: Object.entries(grouped).map(([category, items]) => ({
      category,
      label: LANGUAGE_CATEGORY_LABELS[category as keyof typeof LANGUAGE_CATEGORY_LABELS] ?? category,
      items: (items ?? []).map((item) => ({
        code: item.code,
        name: item.name_en,
        nameTh: item.name_th,
        highDemand: item.is_demand_high === 1,
      })),
    })),
  });
});
