import { Client, Events, GatewayIntentBits, MessageFlags, PermissionFlagsBits, Options } from 'discord.js'
import { failure, logger, runtime, readConfig } from './config.ts'
import { openStore } from './database.ts'
import { render } from './commands.ts'

const env = readConfig(runtime)
const log = logger(env.LOG_LEVEL)
const client = new Client({
  intents: [GatewayIntentBits.Guilds],
  makeCache: Options.cacheWithLimits({ ...Options.DefaultMakeCacheSettings, MessageManager: 0 }),
  allowedMentions: { parse: [] }
})
const store = (() => {
  try { return openStore(env.DATABASE_PATH) }
  catch (error) {
    log.error(failure(error), 'Falha ao abrir o SQLite. Confira o caminho e as permissões.')
    process.exit(1)
  }
})()

client.once(Events.ClientReady, () => log.info('Suzu online'))
client.on(Events.Error, error => log.error(failure(error), 'Falha no cliente'))
client.on(Events.InteractionCreate, async i => {
  if (!i.isChatInputCommand() || !i.inGuild()) return
  try {
    const card = render(store, {
      guild: i.guildId, name: i.commandName,
      admin: i.memberPermissions.has(PermissionFlagsBits.ManageGuild),
      choice: i.options.getString('tema'),
      ping: client.ws.ping, uptime: client.uptime ?? 0
    })
    await i.reply({ embeds: [card], flags: MessageFlags.Ephemeral })
  } catch (error) {
    log.error({ ...failure(error), command: i.commandName }, 'Falha na interação')
    if (!i.replied && !i.deferred) {
      await i.reply({ content: 'Não consegui responder. Tente novamente.', flags: MessageFlags.Ephemeral })
        .catch(e => log.warn(failure(e), 'Interação indisponível'))
    }
  }
})

let stopping = false
async function stop(code: number) {
  if (stopping) return
  stopping = true
  process.exitCode = code
  try { await client.destroy() } finally { store.close() }
}
process.once('SIGINT', () => void stop(0))
process.once('SIGTERM', () => void stop(0))
try { await client.login(env.DISCORD_TOKEN) }
catch (error) {
  log.error(failure(error), 'Falha ao conectar ao Discord')
  await stop(1)
}
