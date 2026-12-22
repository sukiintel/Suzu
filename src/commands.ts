import { EmbedBuilder, InteractionContextType, PermissionFlagsBits, SlashCommandBuilder } from 'discord.js'
import { themes, type Theme, type Store } from './database.ts'
import manifest from '../package.json' with { type: 'json' }

function command(name: string, description: string) {
  return new SlashCommandBuilder().setName(name).setDescription(description)
    .setContexts(InteractionContextType.Guild)
}

export const commands = [
  command('suzu', 'Conheça a Suzu e veja o tema do servidor.'),
  command('ajuda', 'Consulte os comandos disponíveis.'),
  command('ping', 'Veja a latência da conexão com o Discord.'),
  command('status', 'Confira o tempo online e o estado do banco.'),
  command('configurar', 'Altere a cor das respostas da Suzu.')
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild)
    .addStringOption(o => o.setName('tema').setDescription('Cor do servidor').setRequired(true)
      .addChoices(...Object.keys(themes).map(name => ({ name, value: name }))))
]

type Request = {
  guild: string
  name: string
  admin: boolean
  choice?: string | null
  ping: number
  uptime: number
}

export function render(store: Store, req: Request) {
  const card = new EmbedBuilder().setFooter({ text: 'suzu.  /  ' + manifest.version })
  const theme = store.theme(req.guild)
  card.setColor(themes[theme])
  switch (req.name) {
    case 'suzu':
      return card.setTitle('suzu.').setDescription(
        'Oi, sou a Suzu. Use **/ajuda** para ver meus comandos.\nTema do servidor · ' + theme)
    case 'ajuda':
      return card.setTitle('Comandos').setDescription(commands
        .filter(c => req.admin || c.name !== 'configurar')
        .map(c => '**/' + c.name + '** · ' + c.description).join('\n'))
    case 'ping':
      return card.setTitle('Conexão').setDescription(req.ping < 0
        ? 'Aguardando a primeira medição.' : 'Latência · ' + req.ping + ' ms')
    case 'status': {
      const minutes = Math.floor(req.uptime / 60000)
      return card.setTitle('Estado da Suzu').setDescription(
        'Online há ' + Math.floor(minutes / 60) + ' h ' + minutes % 60 + ' min\nSQLite · ' +
        (store.healthy() ? 'disponível' : 'indisponível'))
    }
    case 'configurar': {
      if (!req.admin) return card.setTitle('Você precisa da permissão Gerenciar servidor.')
      if (!req.choice || !Object.hasOwn(themes, req.choice)) return card.setTitle('Tema inválido.')
      const selected = req.choice as Theme
      store.save(req.guild, selected)
      return card.setColor(themes[selected]).setTitle('Tema atualizado').setDescription(selected)
    }
    default:
      return card.setTitle('Comando indisponível. Consulte /ajuda.')
  }
}
