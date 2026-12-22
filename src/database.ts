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
  migrate(db)
  upgrade(db)
  const read = db.prepare('SELECT theme FROM settings WHERE guild_id = ?')
  const write = db.prepare(`INSERT INTO settings VALUES (?, ?)
    ON CONFLICT(guild_id) DO UPDATE SET theme = excluded.theme`)
  return {
    db,
    theme(id: string): Theme {
      return (read.get(id)?.theme as Theme | undefined) ?? 'Vinho'
    },
    save(id: string, theme: Theme) {
      write.run(id, theme)
    },
    healthy() {
      return db.prepare('SELECT 1 AS ok').get()?.ok === 1
    },
    close() {
      db.close()
    },
  }
}
export type Store = ReturnType<typeof openStore>

function migrate(db: DatabaseSync) {
  const version = Number(db.prepare('pragma user_version').get()?.user_version)
  if (version > 2) throw Error('Banco mais recente')
  if (version >= 1) return
  try {
    db.exec(`BEGIN IMMEDIATE;
 CREATE TABLE users(g TEXT,u TEXT,cash INTEGER DEFAULT 0 CHECK(cash>=0),bank INTEGER DEFAULT 0 CHECK(bank>=0),xp INTEGER DEFAULT 0,rep INTEGER DEFAULT 0,wins INTEGER DEFAULT 0,bio TEXT DEFAULT '',job TEXT DEFAULT 'Aprendiz',company TEXT DEFAULT '',PRIMARY KEY(g,u)) STRICT;
 CREATE TABLE seasons(g TEXT,u TEXT,month TEXT,points INTEGER,PRIMARY KEY(g,u,month)) STRICT;
 CREATE INDEX seasonal ON seasons(g,month,points DESC);
 CREATE TABLE items(g TEXT,u TEXT,item TEXT,n INTEGER CHECK(n>=0),PRIMARY KEY(g,u,item)) STRICT;
 CREATE TABLE offers(id INTEGER PRIMARY KEY AUTOINCREMENT,g TEXT,u TEXT,item TEXT,price INTEGER CHECK(price>0)) STRICT;
 CREATE TABLE timers(g TEXT,u TEXT,k TEXT,until INTEGER,PRIMARY KEY(g,u,k)) STRICT;
 CREATE TABLE ledger(id INTEGER PRIMARY KEY,g TEXT,u TEXT,delta INTEGER,reason TEXT,ts INTEGER DEFAULT(unixepoch())) STRICT;
 CREATE INDEX history ON ledger(g,u,id);
 CREATE TABLE receipts(id TEXT PRIMARY KEY,ts INTEGER DEFAULT(unixepoch())) STRICT;
 CREATE TABLE cases(id INTEGER PRIMARY KEY AUTOINCREMENT,g TEXT,u TEXT,actor TEXT,action TEXT,reason TEXT,ts INTEGER DEFAULT(unixepoch())) STRICT;
 CREATE INDEX case_history ON cases(g,u,id);
 CREATE TABLE reminders(id INTEGER PRIMARY KEY,g TEXT,u TEXT,body TEXT,due INTEGER) STRICT;
 CREATE INDEX pending ON reminders(due);
 CREATE TABLE options(g TEXT,k TEXT,v TEXT,PRIMARY KEY(g,k)) STRICT;
 CREATE TABLE tickets(g TEXT,u TEXT,channel TEXT UNIQUE,PRIMARY KEY(g,u)) STRICT;
 PRAGMA user_version=1; COMMIT;`)
  } catch (e) {
    if (db.isTransaction) db.exec('ROLLBACK')
    throw e
  }
}

function upgrade(db: DatabaseSync) {
  if (db.prepare('PRAGMA user_version').get()?.user_version === 2) return
  try {
    db.exec(`BEGIN IMMEDIATE;
 CREATE TABLE auctions(id INTEGER PRIMARY KEY AUTOINCREMENT,g TEXT,seller TEXT,item TEXT,price INTEGER CHECK(price>0),bidder TEXT,expires INTEGER) STRICT;
 CREATE INDEX auction_due ON auctions(expires);
 CREATE TABLE homes(g TEXT,u TEXT,kind TEXT,cost INTEGER,last INTEGER,PRIMARY KEY(g,u)) STRICT;
 CREATE TABLE contracts(id INTEGER PRIMARY KEY AUTOINCREMENT,g TEXT,boss TEXT,worker TEXT,wage INTEGER CHECK(wage>0),expires INTEGER,state TEXT) STRICT;
 CREATE INDEX contracts_due ON contracts(state,expires);
 CREATE TABLE activity(g TEXT,u TEXT,source TEXT,last INTEGER,points INTEGER,PRIMARY KEY(g,u,source)) STRICT;
 CREATE INDEX xp_rank ON users(g,xp DESC,u);
 PRAGMA user_version=2; COMMIT;`)
  } catch (e) {
    if (db.isTransaction) db.exec('ROLLBACK')
    throw e
  }
}
