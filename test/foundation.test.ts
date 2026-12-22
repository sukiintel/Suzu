import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { commands, render } from '../src/commands.ts'
import { openStore, themes } from '../src/database.ts'
import { runtime, registration, failure } from '../src/config.ts'
import { PermissionFlagsBits } from 'discord.js'

const req = { guild: 'a', name: 'configurar', admin: true, choice: 'Marfim', ping: 42, uptime: 3660000 }
test('recusa ambiente incompleto', () => {
  assert.equal(runtime.safeParse({ DISCORD_TOKEN: ' ' }).success, false)
  assert.equal(registration.safeParse({ DISCORD_TOKEN: 'x' }).success, false)
})
test('não inclui mensagem ou cabeçalhos no log de falha', () => {
  const error = Object.assign(new Error('privado'), { code: 50013, headers: { authorization: 'privado' } })
  assert.deepEqual(failure(error), { kind: 'Error', code: 50013 })
})
test('serializa cinco comandos distintos e exige Gerenciar servidor', () => {
  const list = commands.map(c => c.toJSON())
  assert.deepEqual(list.map(c => c.name), ['suzu','ajuda','ping','status','configurar'])
  assert.equal(list[4].default_member_permissions, String(PermissionFlagsBits.ManageGuild))
})
test('isola servidores e preserva o tema ao reabrir o arquivo', t => {
  const dir = mkdtempSync(join(tmpdir(), 'suzu-'))
  const path = join(dir, 'db.sqlite')
  let db = openStore(path)
  t.after(() => { db.close(); rmSync(dir, { recursive: true }) })
  assert.equal(render(db, req).toJSON().color, themes.Marfim)
  db.close()
  db = openStore(path)
  assert.equal(db.theme('a'), 'Marfim')
  assert.equal(db.theme('b'), 'Vinho')
})
test('recusa tema inválido e alterações sem permissão', t => {
  const db = openStore(':memory:')
  t.after(db.close)
  for (const choice of ['__proto__', 'outro', 'constructor']) {
    assert.match(render(db, { ...req, choice }).toJSON().title!, /inválido/)
  }
  render(db, { ...req, admin: false })
  assert.equal(db.theme('a'), 'Vinho')
  assert.doesNotMatch(render(db, { ...req, name: 'ajuda', admin: false }).toJSON().description!, /configurar/)
})
test('exibe ajuda, latência e tempo online', t => {
  const db = openStore(':memory:')
  t.after(db.close)
  const describe = (name: string, ping = 42) => render(db, { ...req, name, ping }).toJSON().description!
  assert.match(describe('suzu'), /ajuda/)
  assert.match(describe('ajuda'), /configurar/)
  assert.match(describe('ping'), /42 ms/)
  assert.match(describe('ping', -1), /Aguardando/)
  assert.match(describe('status'), /1 h 1 min\nSQLite · disponível/)
})
