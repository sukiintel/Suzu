import { DatabaseSync, backup } from 'node:sqlite'
import { mkdirSync, readdirSync, unlinkSync, renameSync } from 'node:fs'
import { join } from 'node:path'

export async function snapshot(db: DatabaseSync, path: string) {
  const dir = path + '.backups'
  mkdirSync(dir, { recursive: true, mode: 0o700 })
  const name = join(dir, Date.now() + '.sqlite')
  await backup(db, name + '.tmp')
  const check = new DatabaseSync(name + '.tmp', { readOnly: true })
  try {
    if (check.prepare('PRAGMA integrity_check').get()?.integrity_check !== 'ok')
      throw Error('Integridade')
  } finally {
    check.close()
  }
  renameSync(name + '.tmp', name)
  for (const old of readdirSync(dir)
    .filter((x) => /^\d{13}\.sqlite$/.test(x))
    .sort()
    .slice(0, -3))
    unlinkSync(join(dir, old))
  return name
}
