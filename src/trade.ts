import type { DatabaseSync } from 'node:sqlite'
import { Notice } from './economy.ts'

export const homes = { Estúdio: 1500, Loft: 4000, Cobertura: 12000 }
const reject = (s: string): never => {
  throw new Notice(s)
}
function move(
  db: DatabaseSync,
  g: string,
  u: string,
  delta: number,
  reason: string,
) {
  if (
    !db
      .prepare('UPDATE users SET cash=cash+? WHERE g=? AND u=? AND cash+?>=0')
      .run(delta, g, u, delta).changes
  )
    reject('Saldo insuficiente.')
  db.prepare('INSERT INTO ledger(g,u,delta,reason) VALUES(?,?,?,?)').run(
    g,
    u,
    delta,
    reason,
  )
}
export function settle(db: DatabaseSync, now = Math.floor(Date.now() / 1000)) {
  db.exec('BEGIN IMMEDIATE')
  try {
    for (const x of db
      .prepare(
        'DELETE FROM auctions WHERE id IN (SELECT id FROM auctions WHERE expires<=? LIMIT 100) RETURNING *',
      )
      .all(now)) {
      if (x.bidder)
        move(
          db,
          String(x.g),
          String(x.seller),
          Number(x.price),
          'Venda em leilão',
        )
      db.prepare(
        'INSERT INTO items VALUES(?,?,?,1) ON CONFLICT(g,u,item) DO UPDATE SET n=n+1',
      ).run(x.g, x.bidder ?? x.seller, x.item)
    }
    for (const x of db
      .prepare(
        "UPDATE contracts SET state='expirado' WHERE state IN ('pendente','ativo') AND expires<=? RETURNING *",
      )
      .all(now))
      move(db, String(x.g), String(x.boss), Number(x.wage), 'Contrato expirado')
    db.exec('COMMIT')
  } catch (e) {
    db.exec('ROLLBACK')
    throw e
  }
}
export function trade(
  db: DatabaseSync,
  g: string,
  u: string,
  cmd: string,
  v: string,
  n: number,
  id: number,
  target: string | undefined,
  now: number,
) {
  const pay = (delta: number, who = u) => move(db, g, who, delta, cmd)
  const amount = () =>
    Number.isSafeInteger(n) && n > 0 && n <= 1000000
      ? n
      : reject('Informe um valor positivo de até 1 milhão.')
  if (cmd === 'imovel') {
    const h = db.prepare('SELECT * FROM homes WHERE g=? AND u=?').get(g, u)
    if (v === 'consultar')
      return h
        ? String(h.kind) +
            ' · aluguel diário de ' +
            Math.floor(Number(h.cost) / 50) +
            ' Rin. Próxima coleta <t:' +
            (Number(h.last) + 86400) +
            ':R>.'
        : 'Estúdio · 1.500 Rin\nLoft · 4.000 Rin\nCobertura · 12.000 Rin\nRevenda por 80% do preço.'
    if (v === 'vender' || v === 'receber') {
      if (!h) throw new Notice('Você ainda não tem um imóvel.')
      const sale = v === 'vender'
      if (sale) db.prepare('DELETE FROM homes WHERE g=? AND u=?').run(g, u)
      else if (
        !db
          .prepare('UPDATE homes SET last=? WHERE g=? AND u=? AND last<=?')
          .run(now, g, u, now - 86400).changes
      )
        reject('Aluguel disponível a cada 24 h.')
      const reward = Math.floor(Number(h.cost) * (sale ? 0.8 : 0.02))
      pay(reward)
      return '+' + reward + ' Rin'
    }
    if (h || !Object.hasOwn(homes, v))
      reject('Você pode ter um imóvel por vez.')
    const cost = homes[v as keyof typeof homes]
    pay(-cost)
    db.prepare('INSERT INTO homes VALUES(?,?,?,?,?)').run(g, u, v, cost, now)
    return v + ' adquirido por ' + cost + ' Rin.'
  }
  if (cmd === 'leiloar') {
    if (
      !db
        .prepare('UPDATE items SET n=n-1 WHERE g=? AND u=? AND item=? AND n>0')
        .run(g, u, v).changes
    )
      reject('Item indisponível.')
    const row = db
      .prepare(
        'INSERT INTO auctions(g,seller,item,price,expires) VALUES(?,?,?,?,?)',
      )
      .run(g, u, v, amount(), now + 3600)
    return (
      'Leilão #' +
      row.lastInsertRowid +
      ' · ' +
      v +
      ' · encerra <t:' +
      (now + 3600) +
      ':R>.'
    )
  }
  if (cmd === 'leiloes')
    return (
      db
        .prepare(
          'SELECT * FROM auctions WHERE g=? AND expires>? ORDER BY expires LIMIT 20',
        )
        .all(g, now)
        .map(
          (x) =>
            '#' +
            x.id +
            ' · ' +
            x.item +
            ' · mínimo ' +
            (Number(x.price) + (x.bidder ? 1 : 0)) +
            ' Rin · <t:' +
            x.expires +
            ':R>',
        )
        .join('\n') || 'Sem leilões ativos.'
    )
  if (cmd === 'lance') {
    const x = db
      .prepare('SELECT * FROM auctions WHERE g=? AND id=? AND expires>?')
      .get(g, id, now)
    if (!x || x.seller === u || amount() < Number(x.price) + (x.bidder ? 1 : 0))
      throw new Notice(
        'Revise o leilão e o lance mínimo. O dono não pode participar.',
      )
    if (x.bidder) pay(Number(x.price), String(x.bidder))
    pay(-n)
    db.prepare('UPDATE auctions SET price=?,bidder=? WHERE id=?').run(n, u, id)
    return n + ' Rin reservados. Um lance maior devolve a reserva.'
  }
  if (cmd === 'contratar') {
    if (
      !target ||
      u === target ||
      !db
        .prepare("SELECT 1 FROM users WHERE g=? AND u=? AND company<>''")
        .get(g, u)
    )
      throw new Notice('Abra uma empresa e escolha outro membro.')
    pay(-amount())
    const row = db
      .prepare(
        "INSERT INTO contracts(g,boss,worker,wage,expires,state) VALUES(?,?,?,?,?,'pendente')",
      )
      .run(g, u, target, n, now + 86400)
    return (
      'Contrato #' +
      row.lastInsertRowid +
      ' · salário reservado. O membro deve aceitar por /contrato e usar /trabalhar em até 24 h após aceitar.'
    )
  }
  if (v === 'listar')
    return (
      db
        .prepare(
          "SELECT * FROM contracts WHERE g=? AND (worker=? OR boss=?) AND state IN ('pendente','ativo') ORDER BY id DESC LIMIT 15",
        )
        .all(g, u, u)
        .map(
          (x) =>
            '#' +
            x.id +
            ' · <@' +
            x.boss +
            '> → <@' +
            x.worker +
            '> · ' +
            x.wage +
            ' Rin · ' +
            x.state +
            ' · <t:' +
            x.expires +
            ':R>',
        )
        .join('\n') || 'Sem contratos abertos.'
    )
  const x = db
    .prepare(
      "SELECT * FROM contracts WHERE g=? AND id=? AND state='pendente' AND expires>?",
    )
    .get(g, id, now)
  if (!x || (v === 'cancelar' ? x.boss : x.worker) !== u)
    throw new Notice('Proposta indisponível.')
  if (v === 'aceitar') {
    db.prepare("UPDATE contracts SET state='ativo',expires=? WHERE id=?").run(
      now + 86400,
      id,
    )
    return 'Use /trabalhar em até 24 h para receber o salário.'
  }
  pay(Number(x.wage), String(x.boss))
  db.prepare("UPDATE contracts SET state='encerrado' WHERE id=?").run(id)
  return 'Reserva devolvida à empresa.'
}
export function salary(db: DatabaseSync, g: string, u: string, now: number) {
  const c = db
    .prepare(
      "UPDATE contracts SET state='pago' WHERE id=(SELECT id FROM contracts WHERE g=? AND worker=? AND state='ativo' AND expires>? ORDER BY expires,id LIMIT 1) RETURNING wage",
    )
    .get(g, u, now)
  if (c) move(db, g, u, Number(c.wage), 'Salário')
  return Number(c?.wage ?? 0)
}
