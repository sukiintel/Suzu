import type { Store } from './database.ts'
export function dashboard(store: Store, g: string) {
  const db = store.db
  const n = (sql: string) => Number(db.prepare('SELECT ' + sql).get(g)?.n ?? 0)
  const money = n('sum(cash+bank) n FROM users WHERE g=?')
  const bars = db
    .prepare(
      'SELECT month,sum(points) n FROM seasons WHERE g=? GROUP BY month ORDER BY month DESC LIMIT 6',
    )
    .all(g)
    .reverse()
  const peak = Math.max(1, ...bars.map((x) => Number(x.n)))
  const fmt = (v: number) => v.toLocaleString('pt-BR')
  const metrics = {
    Perfis: n('count(*) n FROM users WHERE g=?'),
    'Rin disponíveis': money,
    'XP acumulado': n('sum(xp) n FROM users WHERE g=?'),
    Empresas: n("count(*) n FROM users WHERE g=? AND company<>''"),
    Imóveis: n('count(*) n FROM homes WHERE g=?'),
    'Leilões ativos': n(
      'count(*) n FROM auctions WHERE g=? AND expires>unixepoch()',
    ),
    'Contratos ativos': n(
      "count(*) n FROM contracts WHERE g=? AND state='ativo' AND expires>unixepoch()",
    ),
    'Tickets abertos': n('count(*) n FROM tickets WHERE g=?'),
  }
  return `<!doctype html><html lang="pt-BR"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta http-equiv="Content-Security-Policy" content="default-src 'none';style-src 'unsafe-inline'"><title>Suzu · Painel</title>
<style>*{box-sizing:border-box}body{background:#101012;color:#f3efe8;font:16px system-ui;margin:auto;max-width:1024px;padding:5vw}header{display:flex;align-items:center;justify-content:space-between;border-bottom:1px solid #393939}h1{font-size:44px;letter-spacing:-3px}span{color:#ea5271}section{display:grid;grid-template-columns:repeat(auto-fit,minmax(160px,1fr));gap:12px}article{padding:20px;background:#1d1c20;border-radius:12px;overflow-wrap:anywhere}small{color:#c7c4c5}b{display:block;font-size:28px;margin-top:9px}p{display:grid;grid-template-columns:75px auto 90px;align-items:center;gap:12px}i{background:#bf2647;height:14px;border-radius:3px}strong{text-align:right}h2{font-size:20px;margin-top:36px}</style>
<header><h1>suzu<span>.</span></h1><small>${new Date().toISOString().slice(0, 16).replace('T', ' ')} UTC</small></header>
<h2>Visão do servidor</h2><section>${Object.entries(metrics)
    .map(
      ([k, v]) =>
        '<article><small>' + k + '</small><b>' + fmt(v) + '</b></article>',
    )
    .join('')}</section>
<h2>XP por mês</h2>${bars.map((x) => '<p><small>' + String(x.month).replace(/[^0-9-]/g, '') + '</small><i style="width:' + (Number(x.n) * 100) / peak + '%"></i><strong>' + fmt(Number(x.n)) + '</strong></p>').join('') || 'Ainda não há XP registrado.'}
</html>`
}
