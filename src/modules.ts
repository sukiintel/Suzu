import { settings } from './community.ts'
import { community } from './community.ts'
import { modes } from './games.ts'
import {
  ChannelType,
  EmbedBuilder,
  PermissionFlagsBits as P,
  SlashCommandBuilder,
  type ChatInputCommandInteraction,
  type Client,
  type GuildMember,
} from 'discord.js'
import { Notice, play, prices, ranks, games } from './economy.ts'
import { themes, type Store } from './database.ts'

const list: SlashCommandBuilder[] = []
function add(name: string, description: string, permission?: bigint) {
  const c = new SlashCommandBuilder().setName(name).setDescription(description)
  if (permission) c.setDefaultMemberPermissions(permission)
  list.push(c)
  return c
}
function choice(c: SlashCommandBuilder, values: string[]) {
  c.addStringOption((o) =>
    o
      .setName('opcao')
      .setDescription('Escolha uma opção')
      .setRequired(true)
      .addChoices(...values.map((v) => ({ name: v, value: v }))),
  )
  return c
}
function number(c: SlashCommandBuilder, required = true) {
  c.addIntegerOption((o) =>
    o
      .setName('valor')
      .setDescription('Quantidade, ID, minutos ou resposta')
      .setMinValue(1)
      .setMaxValue(1000000)
      .setRequired(required),
  )
  return c
}
function member(c: SlashCommandBuilder, required = true) {
  c.addUserOption((o) =>
    o
      .setName('membro')
      .setDescription('Membro do servidor')
      .setRequired(required),
  )
  return c
}
function body(c: SlashCommandBuilder, required = true) {
  c.addStringOption((o) =>
    o
      .setName('texto')
      .setDescription('Texto ou motivo')
      .setMinLength(1)
      .setMaxLength(120)
      .setRequired(required),
  )
  return c
}
const goods = Object.keys(prices)
member(add('perfil', 'Veja nível, vitórias e reputação.'), false)
add('conquistas', 'Consulte suas medalhas.')
body(add('bio', 'Edite sua biografia.'))
member(add('rep', 'Dê reputação a alguém.'))
choice(
  add('rank', 'Consulte os dez primeiros do servidor.'),
  Object.keys(ranks),
)
add('saldo', 'Veja sua carteira e seu banco.')
add('extrato', 'Consulte as últimas movimentações da carteira.')
add('diario', 'Receba 500 Rin a cada 24 horas.')
add('semanal', 'Receba 1.800 Rin a cada sete dias.')
add('trabalhar', 'Complete um turno a cada 30 minutos.')
choice(add('profissao', 'Escolha sua profissão.'), [
  'Artista',
  'Pescador',
  'Artesão',
])
body(add('empresa', 'Abra por 3.000 Rin ou retire o rendimento diário.'), false)
number(member(add('pagar', 'Envie Rin a outro membro.')))
number(choice(add('banco', 'Movimente seus Rin.'), ['depositar', 'sacar']))
add('loja', 'Consulte preços em Rin.')
choice(add('comprar', 'Compre uma unidade na loja.'), goods)
add('inventario', 'Consulte seus itens.')
choice(member(add('presentear', 'Envie um item.')), goods)
add('fabricar', 'Transforme três Peixes em um Sino.')
number(
  choice(add('anunciar', 'Reserve um item e defina o preço em Rin.'), goods),
)
add('mercado', 'Veja as vinte ofertas mais recentes.')
number(add('oferta', 'Compre pelo ID ou cancele a própria oferta.'))
number(
  choice(
    add(
      'jogar',
      'Tesouro 1–3, adivinhar 1–10, quiz sem resposta para começar, pesca usa Isca.',
    ),
    games,
  ),
  false,
)
choice(
  add('partida', 'Inicie um jogo ou continue. Use reiniciar para recomeçar.'),
  modes,
).addStringOption((o) =>
  o
    .setName('jogada')
    .setDescription('Número, letra, direção ou resposta')
    .setMaxLength(80),
)
add('temporada', 'Veja o ranking de XP do mês em UTC.')
number(
  choice(
    add('leiloar', 'Reserve um item por uma hora e defina o lance inicial.'),
    goods,
  ),
)
add('leiloes', 'Consulte itens e lances mínimos.')
number(add('lance', 'Faça um lance em Rin.')).addIntegerOption((o) =>
  o
    .setName('id')
    .setDescription('Número do leilão')
    .setMinValue(1)
    .setRequired(true),
)
choice(add('imovel', 'Compre pelo nome, receba o aluguel ou venda por 80%.'), [
  'consultar',
  'Estúdio',
  'Loft',
  'Cobertura',
  'receber',
  'vender',
])
number(member(add('contratar', 'Reserve um salário para um turno na empresa.')))
choice(add('contrato', 'Veja propostas, aceite, recuse ou cancele pelo ID.'), [
  'listar',
  'aceitar',
  'recusar',
  'cancelar',
]).addIntegerOption((o) =>
  o.setName('id').setDescription('Número do contrato').setMinValue(1),
)
const economy = new Set(list.map((c) => c.name))
const powers = {
  advertir: P.ModerateMembers,
  silenciar: P.ModerateMembers,
  expulsar: P.KickMembers,
  banir: P.BanMembers,
}
for (const [name, permission] of Object.entries(powers)) {
  const c = member(
    add(name, 'Aplique a medida e registre o motivo.', permission),
  )
  if (name === 'silenciar') number(c)
  body(c)
}
member(add('casos', 'Veja os últimos registros do membro.', P.ModerateMembers))
number(add('limpar', 'Apague até 100 mensagens recentes.', P.ManageMessages))
body(member(add('denunciar', 'Envie relato privado para consulta em /casos.')))
body(number(add('lembrar', 'Receba um lembrete privado em minutos.')))
body(add('ticket', 'Abra um canal privado com a administração.'))
add('fechar', 'Arquive o ticket atual.', P.ManageChannels)
body(add('sugestao', 'Publique uma sugestão com votação.'))
body(add('anunciartexto', 'Publique um aviso no canal.', P.ManageGuild))
choice(
  add(
    'automod',
    'Configure a proteção nativa do Discord contra spam.',
    P.ManageGuild,
  ),
  ['ativar', 'desativar'],
)
add('painel', 'Veja os indicadores do servidor.', P.ManageGuild)
choice(
  add(
    'automacao',
    'Configure o canal atual ou um cargo de entrada.',
    P.ManageGuild,
  ),
  ['boas-vindas', 'cargo', 'desligar'],
).addRoleOption((o) =>
  o.setName('cargo').setDescription('Cargo para novos membros'),
)
body(
  add('sortear', 'Sorteie entre nomes separados por vírgula.', P.ManageGuild),
)
choice(
  add(
    'antiraid',
    'Ative os alertas neste canal privado da equipe.',
    P.ManageGuild,
  ),
  ['ativar', 'desativar'],
)
choice(add('xp', 'Controle o XP por mensagens e voz.', P.ManageGuild), [
  'ativar',
  'desativar',
])
add(
  'dashboard',
  'Baixe o painel do servidor para abrir no navegador.',
  P.ManageGuild,
)
export const extra = list
export function permitted(name: string, permissions: bigint) {
  const c = list.find((c) => c.name === name)
  const p = BigInt(c?.toJSON().default_member_permissions ?? 0)
  return (
    !!c && ((permissions & P.Administrator) !== 0n || (permissions & p) === p)
  )
}
export function hierarchy(
  actor: GuildMember,
  bot: GuildMember,
  target: GuildMember,
) {
  return (
    target.id !== actor.id &&
    target.id !== actor.guild.ownerId &&
    !target.user.bot &&
    (actor.id === actor.guild.ownerId ||
      actor.roles.highest.comparePositionTo(target.roles.highest) > 0) &&
    bot.roles.highest.comparePositionTo(target.roles.highest) > 0
  )
}
export async function execute(
  store: Store,
  i: ChatInputCommandInteraction<'cached'>,
) {
  const { db } = store
  const g = i.guildId,
    u = i.user.id,
    cmd = i.commandName,
    o = i.options
  const n = o.getInteger('valor') ?? 0,
    person = o.getUser('membro'),
    value = o.getString('opcao') ?? o.getString('texto') ?? ''
  const guild = i.guild,
    channel = i.channel
  if (!permitted(cmd, i.memberPermissions.bitfield))
    throw new Notice('Sem permissão para este comando.')
  if (cmd === 'xp') {
    settings(store, g).set('xp', value === 'ativar' ? 'on' : 'off')
    return value === 'ativar'
      ? 'XP de atividade ligado.'
      : 'XP de atividade desligado.'
  }
  if (cmd === 'antiraid') {
    if (value === 'ativar') {
      if (process.env.MEMBER_EVENTS !== 'true')
        throw new Notice(
          'Ative Server Members Intent e MEMBER_EVENTS=true para monitorar entradas.',
        )
      if (
        channel?.type !== ChannelType.GuildText ||
        channel.permissionsFor(guild.roles.everyone)?.has(P.ViewChannel) ||
        !channel
          .permissionsFor(i.client.user)
          ?.has([P.SendMessages, P.ViewChannel])
      )
        throw new Notice(
          'Use um canal da equipe privado com acesso para a Suzu.',
        )
    }
    settings(store, g).set('raid', value === 'ativar' ? i.channelId : '')
    return value === 'ativar'
      ? 'Monitoramento ativo. Alertas neste canal.'
      : 'Monitoramento desativado.'
  }
  const target = person ? await guild.members.fetch(person.id) : undefined
  if (target?.user.bot) throw new Notice('Selecione uma pessoa.')
  if (['automacao', 'painel', 'sortear'].includes(cmd))
    return community(store, i)
  if (economy.has(cmd))
    return play(db, {
      g,
      u,
      cmd,
      n,
      target: person?.id,
      value,
      ref: o.getInteger('id') ?? 0,
      move: o.getString('jogada') ?? '',
      id: i.id,
    })
  if (cmd === 'lembrar') {
    if (n > 43200) throw new Notice('O limite é de 30 dias.')
    if (
      Number(
        db.prepare('SELECT count(*) n FROM reminders WHERE u=?').get(u)?.n,
      ) >= 5
    )
      throw new Notice('Limite de cinco lembretes ativos.')
    db.prepare(
      'INSERT INTO reminders(g,u,body,due) VALUES(?,?,?,unixepoch()+?)',
    ).run(g, u, value, n * 60)
    return (
      'Vou tentar te avisar por DM em ' +
      n +
      ' min. Mantenha as mensagens privadas abertas.'
    )
  }
  if (cmd === 'casos' && target)
    return (
      db
        .prepare(
          'SELECT * FROM cases WHERE g=? AND u=? ORDER BY id DESC LIMIT 10',
        )
        .all(g, target.id)
        .map(
          (x) =>
            '#' +
            x.id +
            ' · ' +
            x.action +
            ' · <@' +
            x.actor +
            '> · <t:' +
            x.ts +
            ':d>\n' +
            x.reason,
        )
        .join('\n') || 'Sem registros.'
    )
  if (target && (Object.hasOwn(powers, cmd) || cmd === 'denunciar')) {
    if (cmd !== 'denunciar') {
      const me = await guild.members.fetchMe()
      if (!hierarchy(i.member, me, target))
        throw new Notice('Confira a hierarquia dos cargos.')
      if (cmd === 'silenciar') {
        if (n > 40320 || !target.moderatable)
          throw new Notice('Confira as permissões e o limite de 28 dias.')
        await target.timeout(n * 60000, value)
      }
      if (cmd === 'expulsar') await target.kick(value)
      if (cmd === 'banir') await target.ban({ reason: value })
    }
    const id = db
      .prepare('INSERT INTO cases(g,u,actor,action,reason) VALUES(?,?,?,?,?)')
      .run(g, target.id, u, cmd, value)
    return 'Registro #' + id.lastInsertRowid + ' salvo.'
  }
  if (cmd === 'automod') {
    const rules = await guild.autoModerationRules.fetch()
    const rule = rules.find(
      (x) => x.creatorId === i.client.user.id && x.name === 'Suzu · Spam',
    )
    if (rule) await rule.edit({ enabled: value === 'ativar' })
    else if (value === 'ativar')
      await guild.autoModerationRules.create({
        name: 'Suzu · Spam',
        eventType: 1,
        triggerType: 3,
        actions: [{ type: 1 }],
        enabled: true,
      })
    return value === 'ativar'
      ? 'Filtro de spam ativo.'
      : 'Filtro da Suzu desativado.'
  }
  if (cmd === 'ticket') {
    const previous = db
      .prepare('SELECT channel FROM tickets WHERE g=? AND u=?')
      .get(g, u)
    if (previous) {
      const channelId = String(previous.channel)
      if (
        Date.now() - Number(BigInt(channelId) >> 22n) - 1420070400000 <
        300000
      )
        return 'Atendimento já solicitado.'
      try {
        await guild.channels.fetch(channelId, { force: true })
        return 'Ticket aberto em <#' + channelId + '>.'
      } catch (e) {
        if (!(e && typeof e === 'object' && 'code' in e && e.code === 10003))
          throw e
      }
      db.prepare('DELETE FROM tickets WHERE channel=?').run(channelId)
    }
    db.prepare('INSERT INTO tickets VALUES(?,?,?)').run(g, u, i.id)
    try {
      const room = await guild.channels.create({
        name: 'ticket-' + i.id.slice(-6),
        type: ChannelType.GuildText,
        permissionOverwrites: [
          { id: g, deny: [P.ViewChannel] },
          ...[u, i.client.user.id].map((id) => ({
            id,
            allow: [P.ViewChannel, P.SendMessages, P.ReadMessageHistory],
          })),
        ],
      })
      db.prepare('UPDATE tickets SET channel=? WHERE g=? AND u=?').run(
        room.id,
        g,
        u,
      )
      await room.send({
        content: '<@' + u + '> · ' + value,
        allowedMentions: { parse: [] },
      })
      return 'Atendimento em <#' + room.id + '>.'
    } catch (e) {
      db.prepare('DELETE FROM tickets WHERE channel=?').run(i.id)
      throw e
    }
  }
  if (!channel || channel.type !== ChannelType.GuildText)
    throw new Notice('Use um canal de texto do servidor.')
  if (cmd === 'fechar') {
    const row = db
      .prepare('SELECT u FROM tickets WHERE g=? AND channel=?')
      .get(g, channel.id)
    if (!row) throw new Notice('Este canal não é um ticket ativo.')
    await channel.permissionOverwrites.edit(String(row.u), {
      ViewChannel: false,
    })
    db.prepare('DELETE FROM tickets WHERE channel=?').run(channel.id)
    return 'Ticket encerrado. Canal preservado para a administração.'
  }
  if (cmd === 'limpar') {
    if (n > 100) throw new Notice('Limite de 100 mensagens.')
    const result = await channel.bulkDelete(n, true)
    return result.size + ' mensagens removidas.'
  }
  if (cmd === 'sugestao' || cmd === 'anunciartexto') {
    const msg = await channel.send({
      embeds: [
        new EmbedBuilder()
          .setColor(themes[store.theme(g)])
          .setTitle(cmd === 'sugestao' ? 'Sugestão' : 'Aviso')
          .setDescription(value)
          .setFooter({ text: i.user.username }),
      ],
    })
    if (cmd === 'sugestao') {
      await msg.react('👍')
      await msg.react('👎')
    }
    return 'Publicado.'
  }
  throw new Notice('Comando inválido.')
}

export async function deliver(store: Store, client: Client) {
  const rows = store.db
    .prepare(
      'DELETE FROM reminders WHERE id IN (SELECT id FROM reminders WHERE due<=unixepoch() ORDER BY due LIMIT 10) RETURNING *',
    )
    .all()
  for (const row of rows)
    await client.users
      .send(String(row.u), {
        content: 'Lembrete · ' + row.body,
        allowedMentions: { parse: [] },
      })
      .catch(() => console.warn('DM indisponível'))
}
