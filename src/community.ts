import { guard } from './activity.ts'
import {
  ChannelType,
  Events,
  PermissionFlagsBits as P,
  type Client,
  type GuildMember,
  type ChatInputCommandInteraction,
} from 'discord.js'
import type { Store } from './database.ts'
import { Notice } from './economy.ts'
import { randomInt } from 'node:crypto'
export function settings(store: Store, g: string) {
  return {
    get: (k: string) =>
      String(
        store.db.prepare('SELECT v FROM options WHERE g=? AND k=?').get(g, k)
          ?.v ?? '',
      ),
    set: (k: string, v: string) =>
      store.db
        .prepare('INSERT OR REPLACE INTO options VALUES(?,?,?)')
        .run(g, k, v),
  }
}
export function listen(client: Client, store: Store) {
  async function welcome(m: GuildMember, join: boolean) {
    if (m.user.bot) return
    if (join && (await guard(m, store))) return
    const cfg = settings(store, m.guild.id)
    const role = m.guild.roles.cache.get(cfg.get('cargo'))
    if (
      join &&
      role &&
      role.editable &&
      !role.managed &&
      role.permissions.bitfield === 0n
    )
      await m.roles.add(role)
    const ch = m.guild.channels.cache.get(cfg.get('entrada'))
    if (ch?.type === ChannelType.GuildText)
      await ch.send({
        content: join
          ? 'Boas-vindas, <@' + m.id + '>. Use /ajuda para começar.'
          : m.user.username + ' saiu do servidor.',
        allowedMentions: { parse: [] },
      })
  }
  client.on(
    Events.GuildMemberAdd,
    (m) =>
      void welcome(m, true).catch(() => console.warn('Falha nas boas-vindas')),
  )
  client.on(Events.GuildMemberRemove, (m) => {
    if (!m.partial)
      void welcome(m, false).catch(() => console.warn('Falha na despedida'))
  })
  client.on(Events.ChannelDelete, (ch) => {
    if ('guild' in ch)
      store.db.prepare('DELETE FROM tickets WHERE channel=?').run(ch.id)
  })
}
export async function community(
  store: Store,
  i: ChatInputCommandInteraction<'cached'>,
) {
  const cfg = settings(store, i.guildId),
    ch = i.channel
  const key = i.options.getString('opcao')
  if (i.commandName === 'painel') {
    const totals = store.db
      .prepare(
        'SELECT count(*) n,coalesce(sum(cash+bank),0) money,coalesce(sum(xp),0) points FROM users WHERE g=?',
      )
      .get(i.guildId)!
    return [
      'Perfis · ' + totals.n,
      'Rin em circulação · ' + totals.money,
      'XP acumulado · ' + totals.points,
      'Tema · ' + store.theme(i.guildId),
      'Boas-vindas · ' +
        (cfg.get('entrada') ? '<#' + cfg.get('entrada') + '>' : 'desligadas'),
      'Cargo · ' +
        (cfg.get('cargo') ? '<@&' + cfg.get('cargo') + '>' : 'desligado'),
    ].join('\n')
  }
  if (i.commandName === 'automacao') {
    if (key === 'desligar') {
      cfg.set('entrada', '')
      cfg.set('cargo', '')
      return 'Automações de entrada desligadas.'
    }
    if (process.env.MEMBER_EVENTS !== 'true')
      throw new Notice(
        'Ative Server Members Intent e MEMBER_EVENTS=true na hospedagem.',
      )
    if (key === 'cargo') {
      const role = i.options.getRole('cargo')
      if (
        !role ||
        role.id === i.guildId ||
        role.managed ||
        !role.editable ||
        role.permissions.bitfield !== 0n ||
        i.user.id !== i.guild.ownerId
      )
        throw new Notice(
          'Apenas o dono pode escolher um cargo gerenciável sem permissões. Revise o acesso aos canais.',
        )
      cfg.set('cargo', role.id)
      return 'Cargo de entrada definido.'
    }
    if (ch?.type !== ChannelType.GuildText)
      throw new Notice('Use um canal de texto.')
    cfg.set('entrada', ch.id)
    return 'Boas-vindas ativadas neste canal.'
  }
  if (i.commandName === 'sortear') {
    const candidates = [
      ...new Set(
        i.options
          .getString('texto', true)
          .split(',')
          .map((x) => x.trim())
          .filter(Boolean),
      ),
    ]
    if (candidates.length < 2)
      throw new Notice('Separe pelo menos dois nomes por vírgula.')
    if (ch?.type !== ChannelType.GuildText)
      throw new Notice('Use um canal de texto.')
    await ch.send({
      content:
        'Sorteio · ' +
        candidates[randomInt(candidates.length)] +
        ' entre ' +
        candidates.length +
        ' nomes.',
      allowedMentions: { parse: [] },
    })
    return 'Resultado publicado.'
  }
  throw new Notice('Opção indisponível.')
}
