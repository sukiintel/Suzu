import test, { type TestContext } from 'node:test'
import assert from 'node:assert/strict'
import { type User } from 'discord.js'
import { openStore } from '../src/database.ts'
import { play } from '../src/economy.ts'
import { settle } from '../src/trade.ts'
import { award, detect } from '../src/activity.ts'
import { profile } from '../src/profile.ts'
import { dashboard } from '../src/dashboard.ts'
import { localPanel } from '../src/web.ts'
import { all } from '../src/sync.ts'
import { once } from 'node:events'
function setup(t: TestContext) {
  const s = openStore(':memory:')
  t.after(s.close)
  let seq = 0
  for (const u of ['a', 'b', 'c'])
    s.db.prepare('INSERT INTO users(g,u,cash) VALUES(?,?,5000)').run('g', u)
  const run = (
    u: string,
    cmd: string,
    value = '',
    n = 0,
    now = 1000,
    target?: string,
  ) =>
    play(
      s.db,
      { u, g: 'g', cmd, value, n, ref: 1, target, id: String(++seq) },
      now,
    )
  const cash = (u: string) =>
    s.db.prepare('SELECT cash FROM users WHERE u=?').get(u)?.cash
  return { run, cash, s }
}
test('leilão devolve cobertura e liquida uma vez', (t) => {
  const { run, cash, s } = setup(t)
  run('a', 'comprar', 'Sino')
  run('a', 'leiloar', 'Sino', 200)
  assert.throws(() => run('a', 'lance', '', 300))
  run('b', 'lance', '', 200)
  assert.throws(() => run('c', 'lance', '', 200))
  run('c', 'lance', '', 300)
  assert.equal(cash('b'), 5000)
  assert.throws(() => run('b', 'lance', '', 400, 4600))
  settle(s.db, 4600)
  settle(s.db, 4800)
  assert.equal(cash('a'), 4800)
  assert.equal(cash('c'), 4700)
  assert.match(run('c', 'inventario'), /Sino × 1/)
})
test('item sem lance volta ao dono', (t) => {
  const { run, s } = setup(t)
  run('a', 'comprar', 'Isca')
  run('a', 'leiloar', 'Isca', 50)
  settle(s.db, 4600)
  assert.match(run('a', 'inventario'), /Isca × 1/)
})
test('salário pago só uma vez mediante aceite e trabalho', (t) => {
  const { run, cash } = setup(t)
  run('a', 'empresa', 'Oficina')
  run('a', 'contratar', '', 250, 1000, 'b')
  assert.throws(() => run('c', 'contrato', 'aceitar'))
  run('b', 'contrato', 'aceitar')
  run('b', 'trabalhar')
  run('b', 'trabalhar', '', 0, 3000)
  assert.equal(cash('b'), 5410)
  assert.equal(cash('a'), 1750)
})
test('contrato expirado restitui reserva', (t) => {
  const { run, cash, s } = setup(t)
  run('a', 'empresa', 'Oficina')
  run('a', 'contratar', '', 250, 1000, 'b')
  run('b', 'contrato', 'aceitar')
  settle(s.db, 87400)
  assert.equal(cash('a'), 2000)
})
test('imóvel único, aluguel e revenda', (t) => {
  const { run, cash } = setup(t)
  run('a', 'imovel', 'Estúdio')
  assert.throws(() => run('a', 'imovel', 'Loft'))
  run('a', 'imovel', 'receber', 0, 87400)
  assert.throws(() => run('a', 'imovel', 'receber', 0, 87401))
  run('a', 'imovel', 'vender')
  assert.equal(cash('a'), 4730)
})
test('atividade respeita intervalos e mês', (t) => {
  const { s } = setup(t)
  for (const [key, interval] of [
    ['chat', 60],
    ['voz', 300],
  ] as const) {
    assert.ok(award(s, 'g', 'a', key, 1000))
    assert.ok(!award(s, 'g', 'a', key, 1000 + interval - 1))
    assert.ok(award(s, 'g', 'a', key, 1000 + interval))
  }
  assert.equal(s.db.prepare('SELECT points FROM seasons').get()?.points, 12)
  assert.equal(s.db.prepare("SELECT xp FROM users WHERE u='a'").get()?.xp, 12)
})
test('anti-raid evita alertas repetidos e expira', () => {
  const w = { joins: [] as number[], young: [] as number[], until: 0 }
  for (let i = 0; i < 3; i++) assert.equal(detect(w, i, 0).hold, false)
  assert.ok(detect(w, 4, 0).alert)
  assert.equal(detect(w, 5, 0).alert, false)
  assert.equal(detect(w, 310000, 0).hold, false)
})
test('perfil protege saldo e abas privadas', (t) => {
  const { s } = setup(t)
  const who = {
    id: 'a',
    username: 'Suzu',
    displayAvatarURL: () => 'https://example.com/a.png',
  } as User
  for (const own of [true, false]) {
    const data = profile(s, 'g', who, own, 'patrimonio')
    assert.equal(
      JSON.stringify(data.embeds[0].toJSON()).includes('5000 Rin'),
      own,
    )
    assert.equal(data.components[0].toJSON().components.length, own ? 3 : 2)
  }
})
test('painel HTTP separa servidores e rejeita outras rotas', async (t) => {
  const { s } = setup(t)
  assert.doesNotMatch(dashboard(s, 'z'), /15.000/)
  const server = localPanel(s, 'g').listen(0, '127.0.0.1')
  t.after(() => {
    server.close()
  })
  await once(server, 'listening')
  const addr = server.address()
  if (!addr || typeof addr === 'string') throw Error()
  const url = 'http://127.0.0.1:' + addr.port
  assert.match(await (await fetch(url)).text(), /15\.000/)
  assert.equal((await fetch(url + '/z')).status, 404)
})
test('registro sem comandos duplicados', () => {
  const list = all.map((c) => c.toJSON().name)
  assert.equal(new Set(list).size, 55)
})
