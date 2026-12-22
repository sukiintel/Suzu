import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { PermissionFlagsBits as P } from 'discord.js'
import { openStore } from '../src/database.ts'
import { snapshot } from '../src/backup.ts'
import { play } from '../src/economy.ts'
import { modes, slide, turn } from '../src/games.ts'
import { all } from '../src/sync.ts'
import { permitted } from '../src/modules.ts'

function setup(t: import('node:test').TestContext) {
  const store = openStore(':memory:')
  t.after(store.close)
  let index = 0
  const run = (
    cmd: string,
    opts: Partial<Parameters<typeof play>[1]> = {},
    now = 100,
  ) =>
    play(
      store.db,
      { id: String(++index), g: 'g', u: 'a', cmd, ...opts },
      now,
      () => 0,
    )
  return { run, db: store.db }
}
test('serializa comandos distintos e separa poderes', () => {
  const names = all.map((c) => c.toJSON().name)
  assert.equal(new Set(names).size, names.length)
  assert.equal(permitted('banir', P.KickMembers), false)
  assert.equal(permitted('banir', P.BanMembers), true)
  assert.equal(permitted('limpar', 0n), false)
  assert.equal(permitted('automod', P.Administrator), true)
})
test('migra V0.1 e recupera arquivo verificado', async (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'suzu-'))
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  const path = join(dir, 'test.sqlite')
  const old = new DatabaseSync(path)
  old.exec(
    "create table settings(guild_id text primary key,theme text); insert into settings values('a','Grafite')",
  )
  old.close()
  const s = openStore(path)
  const file = await snapshot(s.db, path)
  s.close()
  const restored = openStore(file)
  assert.equal(restored.theme('a'), 'Grafite')
  assert.ok(restored.healthy())
  restored.close()
})
test('impede pagamento duplicado e separa servidores', (t) => {
  const { run } = setup(t)
  run('diario')
  const data = { id: 'transfer', target: 'b', n: 450 }
  run('pagar', data)
  assert.throws(() => run('pagar', data), /processada/)
  assert.throws(() => run('pagar', { n: 51, target: 'b' }), /insuficiente/)
  assert.match(run('saldo', { u: 'b' }), /450 Rin/)
  assert.doesNotMatch(run('saldo', { u: 'b', g: 'z' }), /450/)
  assert.match(run('saldo'), /50 Rin/)
  assert.throws(() => run('pagar', { target: 'b', n: -1 }))
})
test('reverte débito e extrato se o crédito falhar', (t) => {
  const { run, db } = setup(t)
  run('diario')
  run('saldo', { u: 'b' })
  db.exec("UPDATE users SET cash=9000000000000 WHERE u='b'")
  assert.throws(() => run('pagar', { target: 'b', n: 1 }))
  assert.match(run('saldo'), /500 Rin/)
  assert.doesNotMatch(run('extrato'), /pagar/)
})
test('banco e intervalos', (t) => {
  const { run } = setup(t)
  run('diario')
  assert.throws(() => run('diario'), /Disponível/)
  run('diario', {}, 86500)
  run('banco', { value: 'depositar', n: 200 })
  assert.throws(() => run('banco', { value: 'sacar', n: 201 }))
  assert.match(run('saldo'), /800 Rin/)
})
test('reserva, compra e cancelamento de ofertas', (t) => {
  const { run } = setup(t)
  run('diario')
  run('comprar', { value: 'Sino' })
  run('anunciar', { value: 'Sino', n: 250 })
  assert.throws(() => run('oferta', { n: 1, u: 'b' }))
  run('diario', { u: 'b' })
  run('oferta', { n: 1, u: 'b' })
  assert.throws(() => run('oferta', { n: 1, u: 'b' }))
  assert.match(run('inventario', { u: 'b' }), /Sino × 1/)
  assert.match(run('saldo'), /250 Rin/)
  run('anunciar', { u: 'b', value: 'Sino', n: 300 })
  run('oferta', { n: 2, u: 'b' })
  assert.match(run('inventario', { u: 'b' }), /Sino × 1/)
})
test('quiz, pontuação, reputação e limite compartilhado', (t) => {
  const { run } = setup(t)
  run('jogar', { value: 'quiz' })
  run('jogar', { value: 'quiz', n: 4 })
  assert.match(run('rank', { value: 'jogos' }), /<@a>/)
  assert.throws(() => run('jogar', { value: 'papel' }))
  assert.throws(() => run('rep', { target: 'a' }))
  run('rep', { target: 'b' })
  assert.match(run('rank', { value: 'reputacao' }), /<@b>/)
})
test('partidas preservadas e fusão única de peças', (t) => {
  const { db } = setup(t)
  for (const m of modes) assert.ok(turn(db, 'g', 'a', m, '').msg)
  assert.match(turn(db, 'g', 'a', 'velha', '1').msg, /X/)
  assert.deepEqual(
    slide([2, 2, 4, 4, ...Array(12).fill(0)], 'esquerda').slice(0, 4),
    [4, 8, 0, 0],
  )
})
test('troca de temporada preserva experiência global', (t) => {
  const { run } = setup(t)
  run('diario')
  assert.match(run('temporada'), /15 XP/)
  assert.match(run('temporada', {}, 4000000), /Sem pontuações/)
  assert.match(run('rank', { value: 'experiencia' }), /15/)
})
import { help } from '../src/help.ts'
test('menu cobre todos os comandos e oculta ações restritas', () => {
  const pages = Array.from({ length: 6 }, (_, i) =>
    help(P.Administrator, 1, String(i)),
  )
  const text = pages.map((p) => p.embeds[0].toJSON().description).join(' ')
  for (const c of all) assert.ok(text.includes('**/' + c.name + '**'), c.name)
  assert.ok(!JSON.stringify(help(0n, 1, '5')).includes('/banir'))
  assert.equal(pages[0].components[0].toJSON().components.length, 1)
})
