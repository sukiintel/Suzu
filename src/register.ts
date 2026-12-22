import { REST, Routes } from 'discord.js'
import { all as commands } from './sync.ts'
import { failure, logger, readConfig, registration } from './config.ts'

const env = readConfig(registration)
const log = logger(env.LOG_LEVEL)
const rest = new REST({ version: '10' }).setToken(env.DISCORD_TOKEN)
try {
  const route = Routes.applicationGuildCommands(env.APPLICATION_ID, env.GUILD_ID)
  for (const command of commands) {
    const { contexts, ...body } = command.toJSON()
    await rest.post(route, { body })
    log.info({ command: command.name }, 'Comando registrado')
  }
} catch (error) {
  log.error(failure(error), 'Registro interrompido. Confira os IDs e o acesso ao servidor.')
  process.exitCode = 1
}
