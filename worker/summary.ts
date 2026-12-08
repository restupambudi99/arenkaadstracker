import { validDay } from './reconciliation.ts';

export async function summaryResponse(c: any) {
  const wid = c.get('workspaceId');
  const offset = Number(c.req.query('offset') ?? 420);
  if (![420, 480, 540].includes(offset)) return c.json({ error: 'Pilih zona waktu WIB, WITA, atau WIT.' }, 400);
  const today = new Date(Date.now() + offset * 60_000).toISOString().slice(0, 10);
  const from = c.req.query('from') ?? today.slice(0, 7) + '-01';
  const to = c.req.query('to') ?? today;
  if (!validDay(from) || !validDay(to) || from > to || Date.parse(to) - Date.parse(from) > 366 * 86_400_000) {
    return c.json({ error: 'Rentang tanggal Ringkasan tidak valid atau melebihi satu tahun.' }, 400);
  }
  const shift = `+${offset} minutes`, year = from.slice(0, 4);
  const scope = 'workspace_id=? AND date(first_seen,?) BETWEEN ? AND ?';
  const bind = [wid, shift, from, to];
  const [leads, stages, spend, events, sources, dailyRows, monthlyRows, years] = await Promise.all([
    c.env.DB.prepare(`SELECT COUNT(*) total,COALESCE(SUM(CASE WHEN status='Closing' THEN 1 ELSE 0 END),0) closing,COALESCE(SUM(CASE WHEN status='Closing' THEN value ELSE 0 END),0) revenue FROM leads WHERE ${scope}`).bind(...bind).first(),
    c.env.DB.prepare(`SELECT status,COUNT(*) count FROM leads WHERE ${scope} GROUP BY status`).bind(...bind).all(),
    c.env.DB.prepare('SELECT COALESCE(SUM(spend),0) total FROM ad_costs WHERE workspace_id=? AND spend_date BETWEEN ? AND ?').bind(wid, from, to).first(),
    c.env.DB.prepare('SELECT COUNT(*) total FROM events WHERE workspace_id=? AND date(created_at,?) BETWEEN ? AND ?').bind(...bind).first(),
    c.env.DB.prepare(`SELECT COALESCE(source,'Direct') source,COUNT(*) count FROM leads WHERE ${scope} GROUP BY source ORDER BY count DESC,source`).bind(...bind).all(),
    c.env.DB.prepare(`SELECT date(first_seen,?) day,COUNT(*) leads,SUM(CASE WHEN status='Closing' THEN 1 ELSE 0 END) closing FROM leads WHERE ${scope} GROUP BY day ORDER BY day`).bind(shift, ...bind).all(),
    c.env.DB.prepare(`SELECT strftime('%m',first_seen,?) month,COUNT(*) leads,SUM(CASE WHEN status='Closing' THEN 1 ELSE 0 END) closing FROM leads WHERE workspace_id=? AND date(first_seen,?) BETWEEN ? AND ? GROUP BY month ORDER BY month`).bind(shift, wid, shift, year + '-01-01', year + '-12-31').all(),
    c.env.DB.prepare("SELECT DISTINCT strftime('%Y',first_seen,?) year FROM leads WHERE workspace_id=? AND date(first_seen) IS NOT NULL ORDER BY year DESC").bind(shift, wid).all(),
  ]);
  const dailyMap = new Map(dailyRows.results.map((r: any) => [r.day, r]));
  const daily = [];
  for (let timestamp = Date.parse(from); timestamp <= Date.parse(to); timestamp += 86_400_000) {
    const day = new Date(timestamp).toISOString().slice(0, 10);
    daily.push(dailyMap.get(day) ?? { day, leads: 0, closing: 0 });
  }
  const monthly = Array.from({ length: 12 }, (_, index) => {
    const month = year + '-' + String(index + 1).padStart(2, '0');
    const row = monthlyRows.results.find((r: any) => Number(r.month) === index + 1);
    return { month, leads: Number(row?.leads ?? 0), closing: Number(row?.closing ?? 0) };
  });
  const revenue = Number(leads?.revenue ?? 0), adSpend = Number(spend?.total ?? 0);
  return c.json({
    leads: Number(leads?.total ?? 0), closing: Number(leads?.closing ?? 0), revenue, spend: adSpend,
    roas: adSpend > 0 ? revenue / adSpend : null, events: Number(events?.total ?? 0),
    stages: stages.results, sources: sources.results, daily, monthly,
    available_years: years.results.map((r: any) => Number(r.year)).filter(Number.isInteger),
    from, to, offset, history_year: Number(year), generated_at: new Date().toISOString(),
  });
}
