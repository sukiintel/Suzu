import { mkdirSync } from 'node:fs'
import { dirname } from 'node:path'
import { DatabaseSync } from 'node:sqlite'

export const themes = { Vinho: 0xbf2647, Grafite: 0x767680, Marfim: 0xf3efe8 }
export type Theme = keyof typeof themes

export function openStore(path: string) {
  mkdirSync(dirname(path), { recursive: true })
  const db = new DatabaseSync(path)
  db.exec(`
    PRAGMA journal_mode=WAL;
    PRAGMA busy_timeout=500;
    CREATE TABLE IF NOT EXISTS settings (
      guild_id TEXT PRIMARY KEY,
      theme TEXT NOT NULL CHECK(theme IN ('Vinho','Grafite','Marfim'))
    ) STRICT;
  `)
  const read = db.prepare('SELECT theme FROM settings WHERE guild_id = ?')
  const write = db.prepare(`INSERT INTO settings VALUES (?, ?)
    ON CONFLICT(guild_id) DO UPDATE SET theme = excluded.theme`)
  return {
    theme(id: string): Theme {
      return (read.get(id)?.theme as Theme | undefined) ?? 'Vinho'
    },
    save(id: string, theme: Theme) { write.run(id, theme) },
    healthy() { return db.prepare('SELECT 1 AS ok').get()?.ok === 1 },
    close() { db.close() }
  }
}
export type Store = ReturnType<typeof openStore>
