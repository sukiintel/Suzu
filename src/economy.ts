import { salary, trade } from './trade.ts'
import { turn } from './games.ts'
import type { DatabaseSync } from 'node:sqlite'
import { randomInt } from 'node:crypto'

export class Notice extends Error {}
export const prices = {
  Isca: 25,
  Peixe: 100,
  Sino: 500,
  Sakura: 1500,
  Coroa: 5000,
}
export const ranks = {
  experiencia: 'xp',
  riqueza: 'cash+bank',
  reputacao: 'rep',
  jogos: 'wins',
}
export const games = [
  'pedra',
  'papel',
  'tesoura',
  'pesca',
  'tesouro',
  'adivinhar',
  'quiz',
  'fazenda',
]
type Request = {
  id: string
  g: string
  u: string
  cmd: string
  move?: string
  ref?: number
  target?: string
  value?: string
  n?: number
}
export function play(
  db: DatabaseSync,
  r: Request,
  now = Math.floor(Date.now() / 1000),
  roll = (n: number) => randomInt(n),
) {
  const { id, g, u, cmd, target, value = '', n = 0 } = r
  const fail = (s: string): never => {
    throw new Notice(s)
  }
  const other = () =>
    target && target !== u ? target : fail('Escolha outro membro.')
  const amount = () =>
    Number.isSafeInteger(n) && n > 0 && n <= 1000000
      ? n
      : fail('Valor inválido.')
  function user(who = u) {
    db.prepare('INSERT OR IGNORE INTO users(g,u) VALUES(?,?)').run(g, who)
    return db
      .prepare('SELECT * FROM users WHERE g=? AND u=?')
      .get(g, who) as unknown as {
      cash: number
      bank: number
      xp: number
      rep: number
      wins: number
      bio: string
      company: string
      job: string
    }
  }
  function cash(delta: number, who = u) {
    if (
      !db
        .prepare(
          'UPDATE users SET cash=cash+? WHERE g=? AND u=? AND cash+? BETWEEN 0 AND 9000000000000',
        )
        .run(delta, g, who, delta).changes
    )
      fail('Saldo insuficiente ou limite atingido.')
    db.prepare('INSERT INTO ledger(g,u,delta,reason) VALUES(?,?,?,?)').run(
      g,
      who,
      delta,
      cmd,
    )
  }
  function item(key: string, delta: number, who = u) {
    if (!Object.hasOwn(prices, key)) fail('Item inválido.')
    db.prepare('INSERT OR IGNORE INTO items VALUES(?,?,?,0)').run(g, who, key)
    if (
      !db
        .prepare(
          'UPDATE items SET n=n+? WHERE g=? AND u=? AND item=? AND n+?>=0',
        )
        .run(delta, g, who, key, delta).changes
    )
      fail('Falta um item · ' + key)
  }
  function wait(k: string, seconds: number) {
    const left =
      Number(
        db
          .prepare('SELECT until FROM timers WHERE g=? AND u=? AND k=?')
          .get(g, u, k)?.until ?? 0,
      ) - now
    if (left > 0) fail('Disponível <t:' + (now + left) + ':R>.')
    db.prepare('INSERT OR REPLACE INTO timers VALUES(?,?,?,?)').run(
      g,
      u,
      k,
      now + seconds,
    )
  }
  const month = new Date(now * 1000).toISOString().slice(0, 7)
  function xp(points: number, win = 0) {
    db.prepare(
      'INSERT INTO seasons VALUES(?,?,?,?) ON CONFLICT(g,u,month) DO UPDATE SET points=points+excluded.points',
    ).run(g, u, month, points)
    db.prepare('UPDATE users SET xp=xp+?,wins=wins+? WHERE g=? AND u=?').run(
      points,
      win,
      g,
      u,
    )
  }
  function run() {
    const a = user()
    switch (cmd) {
      case 'leiloar':
      case 'leiloes':
      case 'lance':
      case 'imovel':
      case 'contratar':
      case 'contrato':
        return trade(db, g, u, cmd, value, n, r.ref ?? 0, target, now)
      case 'perfil':
      case 'conquistas': {
        const p = user(target || u)
        const medals = [
          p.xp >= 100 ? 'Primeiro nível' : '',
          p.wins >= 5 ? 'Competidor' : '',
          p.cash + p.bank >= 1000 ? 'Poupador' : '',
          p.company ? 'Empreendedor' : '',
          p.rep >= 5 ? 'Popular' : '',
        ].filter(Boolean)
        return [
          '<@' + (target || u) + '> · ' + p.job,
          p.bio,
          'Nível ' +
            (1 + Math.floor(p.xp / 100)) +
            '  ·  ' +
            (p.xp % 100) +
            '/100 XP',
          'Reputação ' + p.rep + '  ·  ' + p.wins + ' vitórias',
          p.company,
          medals.join(' · ') || 'Sem medalhas ainda',
        ]
          .filter(Boolean)
          .join('\n')
      }
      case 'bio':
        db.prepare('UPDATE users SET bio=? WHERE g=? AND u=?').run(value, g, u)
        return 'Biografia atualizada.'
      case 'rep': {
        const t = other()
        wait(cmd, 86400)
        user(t)
        db.prepare('UPDATE users SET rep=rep+1 WHERE g=? AND u=?').run(g, t)
        return 'Reputação enviada.'
      }
      case 'temporada':
        return (
          month +
          ' · XP mensal\n' +
          (db
            .prepare(
              'SELECT u,points FROM seasons WHERE g=? AND month=? ORDER BY points DESC,u LIMIT 10',
            )
            .all(g, month)
            .map((x, i) => i + 1 + ' · <@' + x.u + '> · ' + x.points + ' XP')
            .join('\n') || 'Sem pontuações.')
        )
      case 'rank': {
        if (!Object.hasOwn(ranks, value)) fail('Categoria inválida.')
        return (
          db
            .prepare(
              'SELECT u,(' +
                ranks[value as keyof typeof ranks] +
                ') score FROM users WHERE g=? AND score>0 ORDER BY score DESC,u LIMIT 10',
            )
            .all(g)
            .map((x, i) => i + 1 + ' · <@' + x.u + '>   **' + x.score + '**')
            .join('\n') || 'Ainda sem pontuações.'
        )
      }
      case 'saldo':
        return (
          'Carteira · **' + a.cash + ' Rin**\nBanco · **' + a.bank + ' Rin**'
        )
      case 'extrato':
        return (
          db
            .prepare(
              'SELECT * FROM ledger WHERE g=? AND u=? ORDER BY id DESC LIMIT 10',
            )
            .all(g, u)
            .map(
              (x) =>
                '<t:' + x.ts + ':d> · ' + x.reason + ' · ' + x.delta + ' Rin',
            )
            .join('\n') || 'Sem movimentações.'
        )
      case 'diario':
      case 'semanal':
      case 'trabalhar': {
        const [delay, reward] =
          cmd === 'diario'
            ? [86400, 500]
            : cmd === 'semanal'
              ? [604800, 1800]
              : [1800, 80 + (a.job === 'Aprendiz' ? 0 : 20)]
        wait(cmd, delay)
        cash(reward)
        xp(15)
        return (
          '+' +
          (reward + (cmd === 'trabalhar' ? salary(db, g, u, now) : 0)) +
          ' Rin · +15 XP'
        )
      }
      case 'profissao':
        db.prepare('UPDATE users SET job=? WHERE g=? AND u=?').run(value, g, u)
        return value + ' · 100 Rin por turno.'
      case 'empresa':
        if (a.company) {
          wait(cmd, 86400)
          cash(250)
          return a.company + ' · +250 Rin'
        } else {
          if (!value.trim()) fail('Informe um nome. Abrir custa 3.000 Rin.')
          cash(-3000)
          wait(cmd, 86400)
          db.prepare('UPDATE users SET company=? WHERE g=? AND u=?').run(
            value,
            g,
            u,
          )
          return 'Empresa aberta. Volte em 24 h para receber.'
        }
      case 'pagar': {
        const t = other()
        cash(-amount())
        user(t)
        cash(n, t)
        return n + ' Rin enviados para <@' + t + '>.'
      }
      case 'banco': {
        const d = value === 'depositar' ? amount() : -amount()
        if (a.bank + d < 0) fail('Saldo bancário insuficiente.')
        cash(-d)
        db.prepare('UPDATE users SET bank=bank+? WHERE g=? AND u=?').run(
          d,
          g,
          u,
        )
        return 'Banco · ' + (a.bank + d) + ' Rin'
      }
      case 'loja':
        return Object.entries(prices)
          .map(([k, v]) => k + ' · ' + v + ' Rin')
          .join('\n')
      case 'comprar':
        item(value, 1)
        cash(-prices[value as keyof typeof prices])
        return value + ' adicionado ao inventário.'
      case 'inventario':
        return (
          db
            .prepare('SELECT * FROM items WHERE g=? AND u=? AND n>0')
            .all(g, u)
            .map((x) => x.item + ' × ' + x.n)
            .join('\n') || 'Inventário vazio.'
        )
      case 'presentear':
        item(value, -1)
        item(value, 1, other())
        return 'Presente entregue.'
      case 'fabricar':
        item('Peixe', -3)
        item('Sino', 1)
        return 'Você fabricou um Sino.'
      case 'anunciar':
        item(value, -1)
        return (
          'Oferta #' +
          db
            .prepare('INSERT INTO offers(g,u,item,price) VALUES(?,?,?,?)')
            .run(g, u, value, amount()).lastInsertRowid
        )
      case 'mercado':
        return (
          db
            .prepare('SELECT * FROM offers WHERE g=? ORDER BY id DESC LIMIT 20')
            .all(g)
            .map(
              (x) =>
                '#' +
                x.id +
                ' · ' +
                x.item +
                ' · ' +
                x.price +
                ' Rin · <@' +
                x.u +
                '>',
            )
            .join('\n') || 'Sem ofertas.'
        )
      case 'oferta': {
        const o = db
          .prepare('SELECT * FROM offers WHERE g=? AND id=?')
          .get(g, n)
        if (!o) throw new Notice('Oferta indisponível.')
        if (o.u !== u) {
          cash(-Number(o.price))
          cash(Number(o.price), String(o.u))
        }
        item(String(o.item), 1)
        db.prepare('DELETE FROM offers WHERE id=?').run(n)
        return o.u === u ? 'Oferta cancelada.' : 'Compra concluída.'
      }
      case 'partida': {
        const result = turn(db, g, u, value, r.move ?? '')
        if (result.win) xp(10, 1)
        return result.msg
      }
      case 'jogar': {
        if (!games.includes(value)) fail('Jogo inválido.')
        if (value === 'quiz' && !n) {
          const x = 2 + roll(11),
            y = 2 + roll(11)
          db.prepare('INSERT OR REPLACE INTO timers VALUES(?,?,?,?)').run(
            g,
            u,
            'quiz',
            x * y,
          )
          return x + ' × ' + y + ' = ? Use /jogar quiz com a resposta.'
        }
        wait('game', 60)
        let win = false,
          detail = ''
        if (value === 'quiz') {
          const q = db
            .prepare(
              "DELETE FROM timers WHERE g=? AND u=? AND k='quiz' RETURNING until",
            )
            .get(g, u)
          if (!q) throw new Notice('Peça uma pergunta sem informar resposta.')
          win = q.until === n
          detail = 'Resposta · ' + q.until
        } else if (value === 'pesca') {
          item('Isca', -1)
          item('Peixe', 1)
          win = true
          detail = 'Você pescou um Peixe.'
        } else if (value === 'fazenda') {
          wait('harvest', 3600)
          win = true
          detail = 'Colheita feita.'
        } else if (value === 'tesouro' || value === 'adivinhar') {
          const max = value === 'tesouro' ? 3 : 10
          if (n < 1 || n > max) fail('Escolha de 1 a ' + max + '.')
          const result = 1 + roll(max)
          win = n === result
          detail = 'Número sorteado · ' + result
        } else {
          const bot = roll(3)
          win = (games.indexOf(value) - bot + 3) % 3 === 1
          detail =
            'Suzu escolheu ' +
            games[bot] +
            '.' +
            (games[bot] === value ? ' Empate.' : '')
        }
        if (win) {
          cash(15)
          xp(10, 1)
        } else xp(2)
        return detail + (win ? ' +15 Rin · +10 XP' : ' +2 XP')
      }
      default:
        return fail('Comando indisponível.')
    }
  }
  db.exec('BEGIN IMMEDIATE')
  try {
    if (
      !db.prepare('INSERT OR IGNORE INTO receipts(id) VALUES(?)').run(id)
        .changes
    )
      fail('Interação já processada.')
    const result = run()
    db.exec('COMMIT')
    return result
  } catch (e) {
    db.exec('ROLLBACK')
    throw e
  }
}
