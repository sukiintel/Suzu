import { Events, ChannelType, type Client, type GuildMember } from 'discord.js'
import type { Store } from './database.ts'
import { settings } from './community.ts'
export function award(
  s: Store,
  g: string,
  u: string,
  source: 'voz' | 'chat',
  now: number,
) {
  const db = s.db,
    amount = source === 'voz' ? 4 : 2
  db.exec('BEGIN IMMEDIATE')
  try {
    const changed = db
      .prepare(
        'INSERT INTO activity VALUES(?,?,?,?,?) ON CONFLICT(g,u,source) DO UPDATE SET last=excluded.last,points=points+excluded.points WHERE last<=?',
      )
      .run(
        g,
        u,
        source,
        now,
        amount,
        now - (source === 'voz' ? 300 : 60),
      ).changes
    if (changed) {
      db.prepare(
        'INSERT INTO users(g,u,xp) VALUES(?,?,?) ON CONFLICT(g,u) DO UPDATE SET xp=xp+excluded.xp',
      ).run(g, u, amount)
      db.prepare(
        'INSERT INTO seasons VALUES(?,?,?,?) ON CONFLICT(g,u,month) DO UPDATE SET points=points+excluded.points',
      ).run(g, u, new Date(now * 1000).toISOString().slice(0, 7), amount)
    }
    db.exec('COMMIT')
    return !!changed
  } catch (e) {
    db.exec('ROLLBACK')
    throw e
  }
}
export function watch(client: Client, s: Store) {
  const previous = new Map<string, number>()
  const safe = (fn: () => void) => {
    try {
      fn()
    } catch {
      console.warn('Falha de atividade')
    }
  }
  client.on(Events.MessageCreate, (m) =>
    safe(() => {
      if (
        !m.guildId ||
        m.author.bot ||
        m.webhookId ||
        m.system ||
        settings(s, m.guildId).get('xp') === 'off'
      )
        return
      award(s, m.guildId, m.author.id, 'chat', Math.floor(Date.now() / 1000))
    }),
  )
  client.on(Events.VoiceStateUpdate, (old, next) => {
    if (old.channelId !== next.channelId || next.mute || next.deaf)
      previous.delete(next.guild.id + ':' + next.id)
  })
  const timer = setInterval(
    () =>
      safe(() => {
        const now = Math.floor(Date.now() / 1000),
          active = new Set<string>()
        for (const guild of client.guilds.cache.values()) {
          if (settings(s, guild.id).get('xp') === 'off') continue
          const rooms = new Map<string, string[]>()
          for (const v of guild.voiceStates.cache.values()) {
            if (
              !v.channelId ||
              v.channelId === guild.afkChannelId ||
              v.mute ||
              v.deaf ||
              v.suppress ||
              !v.member ||
              v.member.user.bot
            )
              continue
            const room = rooms.get(v.channelId) ?? []
            room.push(v.id)
            rooms.set(v.channelId, room)
          }
          for (const ids of rooms.values())
            if (ids.length >= 2)
              for (const id of ids) {
                const key = guild.id + ':' + id
                active.add(key)
                if (!previous.has(key)) previous.set(key, now)
                if (now - previous.get(key)! >= 300) {
                  award(s, guild.id, id, 'voz', now)
                  previous.set(key, now)
                }
              }
        }
        for (const key of previous.keys())
          if (!active.has(key)) previous.delete(key)
      }),
    30000,
  )
  timer.unref()
}
type Wave = { joins: number[]; young: number[]; until: number }
export function detect(w: Wave, now: number, age: number) {
  w.joins = w.joins.filter((x) => now - x < 20000)
  w.young = w.young.filter((x) => now - x < 30000)
  w.joins.push(now)
  if (age < 7 * 86400000) w.young.push(now)
  const alert = now >= w.until && (w.joins.length >= 8 || w.young.length >= 4)
  if (alert) w.until = now + 300000
  return { alert, hold: now < w.until }
}
const waves = new Map<string, Wave>()
export async function guard(m: GuildMember, s: Store) {
  const cfg = settings(s, m.guild.id),
    channel = cfg.get('raid')
  if (!channel) return false
  const w = waves.get(m.guild.id) ?? {
    joins: [],
    young: [],
    until: Number(cfg.get('until')),
  }
  waves.set(m.guild.id, w)
  const now = Date.now(),
    result = detect(w, now, now - m.user.createdTimestamp)
  if (result.alert) {
    cfg.set('until', String(w.until))
    const ch = m.guild.channels.cache.get(channel)
    if (ch?.type === ChannelType.GuildText)
      await ch.send(
        'Pico de entradas · ' +
          w.joins.length +
          ' em 20 s, ' +
          w.young.length +
          ' contas recentes em 30 s. Boas-vindas e cargos automáticos pausados por 5 minutos. Revise os novos membros.',
      )
  }
  return result.hold
}
