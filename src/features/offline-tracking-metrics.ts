export type MatrixMetricRow = {
  impressions: number; results: number; reach: number | null; frequency: number | null;
  link_clicks: number | null; video_3s: number | null; thruplays: number | null;
};

export function hasMatrixData(key: string, rows: MatrixMetricRow[], target: number): boolean {
  if (!rows.length || rows.some(row => row.impressions <= 0)) return false;
  if (key.includes('frequency') && rows.some(row => row.frequency === null || row.frequency <= 0)) return false;
  if (key.includes('reach') && rows.some(row => row.reach === null || row.reach <= 0)) return false;
  if (key.includes('ctr') && rows.some(row => row.link_clicks === null)) return false;
  if (key.includes('hook') && (rows.some(row => row.video_3s === null) || !rows.some(row => (row.video_3s ?? 0) > 0))) return false;
  if (key.includes('hold') && rows.some(row => row.thruplays === null)) return false;
  if (key.includes('conversion') && !rows.some(row => (row.link_clicks ?? 0) > 0)) return false;
  // A zero-result ad has no finite cost per result; zero would look artificially cheap.
  if (key.includes('cpr') && (target <= 0 || !rows.some(row => row.results > 0))) return false;
  return true;
}

export function matrixCuts(xLimit: number, yLimit: number, xMax: number, yMax: number) {
  return { xCut: xLimit / xMax, yCut: 1 - yLimit / yMax };
}

export function creativeStatus(spend: number, results: number, ctr: number, target: number, ctrLimit: number) {
  if (!results || !target) return 'review' as const;
  const cost = spend / results;
  if (cost > target * 1.2 && ctr < ctrLimit) return 'replace' as const;
  if (cost > target) return 'prepare' as const;
  return 'keep' as const;
}

export function breakdownSummary(items: Array<{ spend: number; results: number }>) {
  const spend = items.reduce((sum, item) => sum + item.spend, 0);
  const results = items.reduce((sum, item) => sum + item.results, 0);
  return { spend, average: results ? spend / results : 0 };
}
