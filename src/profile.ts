import {
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  EmbedBuilder,
  escapeMarkdown,
  type User,
} from 'discord.js'
import { themes, type Store } from './database.ts'
export function profile(
  store: Store,
  g: string,
  who: User,
  own: boolean,
  page = 'resumo',
) {
  const db = store.db,
    u = who.id
  const p = db.prepare('SELECT * FROM users WHERE g=? AND u=?').get(g, u)
  if (!p) throw Error('Perfil indisponível')
  const xp = Number(p.xp),
    step = Math.floor((xp % 100) / 10)
  const card = new EmbedBuilder()
    .setColor(themes[store.theme(g)])
    .setAuthor({
      name: who.globalName || who.username,
      iconURL: who.displayAvatarURL(),
    })
    .setThumbnail(who.displayAvatarURL({ size: 256 }))
    .setFooter({ text: 'suzu.   /   ' + String(p.job) })
  const field = (name: string, val: unknown) => ({
    name,
    value: String(val),
    inline: true,
  })
  if (page === 'atividade') {
    const score = db
      .prepare(
        "SELECT points FROM seasons WHERE g=? AND u=? AND month=strftime('%Y-%m','now')",
      )
      .get(g, u)
    const activity = (source: string) =>
      db
        .prepare('SELECT points FROM activity WHERE g=? AND u=? AND source=?')
        .get(g, u, source)?.points ?? 0
    card
      .setTitle('Atividade')
      .addFields(
        field('XP mensal', score?.points ?? 0),
        field('XP total', xp),
        field('Vitórias', p.wins),
        field('XP em mensagens', activity('chat')),
        field('XP em voz', activity('voz')),
      )
  } else if (page === 'patrimonio' && own) {
    const h = db.prepare('SELECT kind FROM homes WHERE g=? AND u=?').get(g, u)
    const inv = db
      .prepare('SELECT sum(n) n FROM items WHERE g=? AND u=?')
      .get(g, u)
    card
      .setTitle('Meu patrimônio')
      .addFields(
        field('Carteira', p.cash + ' Rin'),
        field('Banco', p.bank + ' Rin'),
        field('Itens', inv?.n ?? 0),
        field('Imóvel', h?.kind ?? 'Nenhum'),
        field('Empresa', escapeMarkdown(String(p.company)) || 'Nenhuma'),
      )
  } else {
    const pos =
      Number(
        db
          .prepare(
            'SELECT count(*) n FROM users WHERE g=? AND (xp>? OR (xp=? AND u<?))',
          )
          .get(g, xp, xp, u)?.n,
      ) + 1
    card
      .setTitle('Nível ' + (1 + Math.floor(xp / 100)))
      .setDescription(
        [
          escapeMarkdown(String(p.bio)),
          '▰'.repeat(step) +
            '▱'.repeat(10 - step) +
            '  ' +
            (xp % 100) +
            ' / 100 XP',
        ]
          .filter(Boolean)
          .join('\n\n'),
      )
      .addFields(
        field('Ranking', xp ? '#' + pos : '—'),
        field('Reputação', p.rep),
        field('Vitórias', p.wins),
      )
  }
  const row = new ActionRowBuilder<ButtonBuilder>()
  for (const [key, label] of Object.entries({
    resumo: 'Perfil',
    atividade: 'Atividade',
    ...(own ? { patrimonio: 'Patrimônio' } : {}),
  }))
    row.addComponents(
      new ButtonBuilder()
        .setCustomId('perfil:' + u + ':' + key)
        .setStyle(ButtonStyle.Secondary)
        .setLabel(label)
        .setDisabled(page === key),
    )
  return { embeds: [card], components: [row] }
}
