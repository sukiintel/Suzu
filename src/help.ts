import {
  ActionRowBuilder,
  EmbedBuilder,
  StringSelectMenuBuilder,
  PermissionFlagsBits as P,
} from 'discord.js'
import { all } from './sync.ts'
import { permitted } from './modules.ts'
const groups = [
  ['Primeiros passos', 'suzu ajuda ping status configurar'],
  ['Perfil e jogos', 'perfil bio conquistas rep rank temporada jogar partida'],
  [
    'Economia',
    'diario semanal trabalhar profissao empresa contratar contrato imovel saldo extrato pagar banco',
  ],
  [
    'Itens e mercado',
    'loja comprar inventario fabricar presentear mercado anunciar oferta leiloar leiloes lance',
  ],
  [
    'Comunidade',
    'lembrar ticket denunciar sugestao sortear anunciartexto fechar',
  ],
  [
    'Administração',
    'painel dashboard xp antiraid automacao automod casos advertir silenciar expulsar banir limpar',
  ],
]
export function help(bits: bigint, color: number, page = '0') {
  const pages = groups
    .map(([label, names], index) => ({
      label,
      value: String(index),
      rows: all.filter(
        (c) =>
          names.split(' ').includes(c.name) &&
          (c.name === 'configurar'
            ? Boolean(bits & (P.ManageGuild | P.Administrator))
            : ['suzu', 'ping', 'status', 'ajuda'].includes(c.name) ||
              permitted(c.name, bits)),
      ),
    }))
    .filter((p) => p.rows.length)
  const active = pages.find((p) => p.value === page) ?? pages[0]
  const menu = new StringSelectMenuBuilder()
    .setCustomId('suzu-help')
    .setPlaceholder('Escolha uma categoria')
    .addOptions(
      pages.map((p) => ({
        label: p.label,
        value: p.value,
        default: p === active,
      })),
    )
  const card = new EmbedBuilder()
    .setTitle('suzu.  /  ' + active.label)
    .setColor(color)
    .setDescription(
      active.rows
        .map((c) => '**/' + c.name + '**  ·  ' + c.description)
        .join('\n\n'),
    )
  return {
    embeds: [card],
    components: [
      new ActionRowBuilder<StringSelectMenuBuilder>().addComponents(menu),
    ],
  }
}
