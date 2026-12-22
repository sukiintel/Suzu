import { Routes, type Client } from 'discord.js'
import { commands } from './commands.ts'
import { extra } from './modules.ts'
import type { Store } from './database.ts'
import { createHash } from 'node:crypto'

export const all = [...commands, ...extra]
export async function sync(client: Client<true>, store: Store) {
  if (process.env.AUTO_REGISTER === 'false') return
  const id =
    process.env.GUILD_ID?.trim() ||
    (client.guilds.cache.size === 1
      ? client.guilds.cache.firstKey()
      : undefined)
  if (!id || !client.guilds.cache.has(id)) throw Error('GUILD_ID')
  const route = Routes.applicationGuildCommands(client.user.id, id)
  const bodies = all.map((c) => {
    const { contexts, ...body } = c.toJSON()
    return body
  })
  const hash = createHash('sha256').update(JSON.stringify(bodies)).digest('hex')
  const key = 'sync-' + client.user.id
  if (
    store.db.prepare('SELECT v FROM options WHERE g=? AND k=?').get(id, key)
      ?.v === hash
  )
    return
  for (const body of bodies) await client.rest.post(route, { body })
  store.db
    .prepare('INSERT OR REPLACE INTO options VALUES(?,?,?)')
    .run(id, key, hash)
}
