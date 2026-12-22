import { watch } from './activity.ts'
import { settle } from './trade.ts'
import { dashboard } from './dashboard.ts'
import { localPanel } from './web.ts'
import { profile } from './profile.ts'
import { help } from './help.ts'
import { listen } from './community.ts'
import { snapshot } from './backup.ts'
import { sync } from './sync.ts'
import { extra, execute, deliver } from './modules.ts'
import { Notice } from './economy.ts'
import {
  EmbedBuilder,
  Client,
  Events,
  GatewayIntentBits,
  MessageFlags,
  PermissionFlagsBits,
  Options,
} from 'discord.js'
import { failure, logger, runtime, readConfig } from './config.ts'
import { openStore, themes } from './database.ts'
import { render } from './commands.ts'

const env = readConfig(runtime)
const log = logger(env.LOG_LEVEL)
const client = new Client({
  intents: [
    GatewayIntentBits.Guilds,
    GatewayIntentBits.GuildMessages,
    GatewayIntentBits.GuildVoiceStates,
    ...(process.env.MEMBER_EVENTS === 'true'
      ? [GatewayIntentBits.GuildMembers]
      : []),
  ],
  makeCache: Options.cacheWithLimits({
    ...Options.DefaultMakeCacheSettings,
    MessageManager: 0,
  }),
  allowedMentions: { parse: [] },
})
const store = (() => {
  try {
    return openStore(env.DATABASE_PATH)
  } catch (error) {
    log.error(
      failure(error),
      'Falha ao abrir o SQLite. Confira o caminho e as permissões.',
    )
    process.exit(1)
  }
})()

listen(client, store)
watch(client, store)
const web =
  process.env.LOCAL_PANEL === 'true' && process.env.GUILD_ID
    ? localPanel(store, process.env.GUILD_ID)
    : undefined
web
  ?.on('error', () => log.error('Painel local indisponível'))
  .listen(8787, '127.0.0.1')
const settleDue = () => {
  try {
    settle(store.db)
  } catch (e) {
    log.error(failure(e), 'Falha na liquidação')
  }
}
settleDue()
setInterval(settleDue, 15000).unref()
client.once(Events.ClientReady, (ready) => {
  log.info('Suzu online')
  sync(ready, store)
    .then(() => log.info('Sincronização concluída'))
    .catch((e) =>
      log.error(failure(e), 'Confira GUILD_ID e permissões de registro'),
    )
  setInterval(
    () =>
      void deliver(store, ready).catch((e) =>
        log.warn(failure(e), 'Lembretes indisponíveis'),
      ),
    15000,
  ).unref()
  const daily = async () => {
    store.db.exec('DELETE FROM receipts WHERE ts < unixepoch()-604800')
    await snapshot(store.db, env.DATABASE_PATH)
    store.db
      .prepare("INSERT OR REPLACE INTO options VALUES('','backup',?)")
      .run(String(Date.now()))
    log.info('Backup local verificado')
  }
  const run = () =>
    void daily().catch((e) => log.error(failure(e), 'Falha no backup'))
  const last = Number(
    store.db.prepare("SELECT v FROM options WHERE g='' AND k='backup'").get()
      ?.v ?? 0,
  )
  if (Date.now() - last >= 86400000) run()
  setInterval(run, 86400000).unref()
})
client.on(Events.Error, (error) =>
  log.error(failure(error), 'Falha no cliente'),
)
client.on(Events.InteractionCreate, async (i) => {
  if (i.isButton() && i.inGuild() && i.customId.startsWith('perfil:')) {
    try {
      const [, uid, page] = i.customId.split(':')
      await i.deferUpdate()
      const who = await i.client.users.fetch(uid)
      await i.editReply(profile(store, i.guildId, who, i.user.id === uid, page))
    } catch (e) {
      log.warn(failure(e), 'Perfil indisponível')
    }
    return
  }
  if (i.isStringSelectMenu() && i.customId === 'suzu-help' && i.inGuild()) {
    await i
      .update(
        help(
          i.memberPermissions.bitfield,
          themes[store.theme(i.guildId)],
          i.values[0],
        ),
      )
      .catch(() => log.warn('Menu indisponível'))
    return
  }
  if (!i.isChatInputCommand() || !i.inGuild()) return
  try {
    if (extra.some((c) => c.name === i.commandName)) {
      await i.deferReply({ flags: MessageFlags.Ephemeral })
      if (!i.inCachedGuild())
        throw new Notice('Servidor indisponível. Tente novamente.')
      if (i.commandName === 'dashboard') {
        if (!i.memberPermissions.has(PermissionFlagsBits.ManageGuild))
          throw new Notice('Exige Gerenciar servidor.')
        await i.editReply({
          files: [
            {
              attachment: Buffer.from(dashboard(store, i.guildId)),
              name: 'suzu.html',
            },
          ],
        })
        return
      }
      const message = await execute(store, i)
      const embed = new EmbedBuilder()
        .setTitle('suzu.  /  ' + i.commandName)
        .setColor(themes[store.theme(i.guildId)])
        .setDescription(message)
      if (i.commandName === 'perfil') {
        const who = i.options.getUser('membro') ?? i.user
        await i.editReply(profile(store, i.guildId, who, who.id === i.user.id))
        return
      }
      await i.editReply({ embeds: [embed] })
      return
    }
    const card = render(store, {
      guild: i.guildId,
      name: i.commandName,
      admin: i.memberPermissions.has(PermissionFlagsBits.ManageGuild),
      choice: i.options.getString('tema'),
      ping: client.ws.ping,
      uptime: client.uptime ?? 0,
    })
    if (i.commandName === 'ajuda') {
      await i.reply({
        ...help(i.memberPermissions.bitfield, themes[store.theme(i.guildId)]),
        flags: MessageFlags.Ephemeral,
      })
      return
    }
    await i.reply({ embeds: [card], flags: MessageFlags.Ephemeral })
  } catch (error) {
    if (i.deferred) {
      if (!(error instanceof Notice))
        log.error({ ...failure(error), command: i.commandName }, 'Erro na ação')
      await i
        .editReply({
          content:
            error instanceof Notice
              ? error.message
              : 'Confira as permissões e o resultado da ação antes de repetir.',
        })
        .catch(() => log.warn('Resposta indisponível'))
      return
    }
    log.error(
      { ...failure(error), command: i.commandName },
      'Falha na interação',
    )
    if (!i.replied && !i.deferred) {
      await i
        .reply({
          content: 'Não consegui responder. Tente novamente.',
          flags: MessageFlags.Ephemeral,
        })
        .catch((e) => log.warn(failure(e), 'Interação indisponível'))
    }
  }
})

let stopping = false
async function stop(code: number) {
  if (stopping) return
  web?.close()
  stopping = true
  process.exitCode = code
  try {
    await client.destroy()
  } finally {
    store.close()
  }
}
process.once('SIGINT', () => void stop(0))
process.once('SIGTERM', () => void stop(0))
try {
  await client.login(env.DISCORD_TOKEN)
} catch (error) {
  log.error(failure(error), 'Falha ao conectar ao Discord')
  await stop(1)
}
