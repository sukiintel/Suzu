# suzu. · Foundation

Bot modular para Discord em português brasileiro. Versão 0.3.0-alpha.

## Comandos

As consultas são privadas. Sugestões, avisos e sorteios publicam mensagens no canal escolhido. Veja o guia abaixo.

| Comando | Resultado |
| --- | --- |
| /suzu | Apresentação e tema ativo |
| /ajuda | Lista filtrada pelas permissões do membro |
| /ping | Latência do gateway do Discord |
| /status | Tempo de conexão e leitura de teste do SQLite |
| /configurar tema | Troca a cor entre Vinho, Grafite e Marfim. Exige Gerenciar servidor |

## Preparação

Use Node.js 24.12 ou superior com suporte a TypeScript nativo e node:sqlite. O projeto roda diretamente dos fontes. Para desenvolvimento, na raiz do repositório, execute

```sh
npm ci --ignore-scripts
npm run check
npm test
```

Os testes usam bancos temporários, sem conexão com o Discord. O workflow Foundation repete a validação em pushes e pull requests.

## Configuração do Discord

1. Crie uma aplicação no Discord Developer Portal e instale o bot no servidor de teste com os escopos bot e applications.commands. Permita visualizar o canal, enviar mensagens e incorporar links. A Suzu usa Guilds, GuildMessages e GuildVoiceStates. O conteúdo de mensagens não é necessário.
2. Use as variáveis do painel ou copie .env.example para .env localmente. Defina DISCORD_TOKEN com o token do bot, APPLICATION_ID com o ID da aplicação e GUILD_ID com o ID do servidor. Mantenha o token fora do Git, dos logs e de mensagens.
3. Para registrar os comandos no servidor indicado, execute npm run register. Repita quando as definições mudarem. O registro atualiza comandos por nome, preserva os demais e não remove nomes antigos. Em caso de falha parcial, corrija a configuração e repita.
4. Execute npm start. Teste /ajuda com e sem Gerenciar servidor. Altere o tema e reinicie para verificar /suzu.

## FadeHost

Confira a versão com node -v e use a pasta que contém package.json. Para execução, instale com npm ci --omit=dev --ignore-scripts e use npm start. Se o painel exigir o arquivo de entrada, use src/index.ts com Node compatível e as variáveis fornecidas pelo painel. O registro manual é opcional.

DATABASE_PATH aponta por padrão para ./data/suzu.sqlite. Use um diretório gravável e persistente, preservado nas atualizações. Rode uma única instância. Para uma cópia offline, encerre o processo normalmente antes de copiar o diretório inteiro, incluindo arquivos WAL existentes. A versão do Node, a persistência e o consumo de memória precisam ser verificados no plano contratado.

## Estrutura

- src/index.ts conecta o cliente, encaminha interações e fecha o banco ao encerrar.
- src/config.ts valida o ambiente e limita os campos de erro registrados pelo Pino. LOG_LEVEL aceita debug, info, warn ou error.
- src/commands.ts reúne definições, permissões e apresentação dos comandos.
- src/database.ts gerencia os dados dos módulos em SQLite com WAL.
- src/register.ts registra comandos por servidor mediante execução explícita.

## Comunidade · V0.2

Use /ajuda e escolha uma categoria no menu. A inicialização registra as definições novas ou alteradas no servidor de GUILD_ID. Se houver um único servidor, a Suzu identifica o ID sozinha. Com vários servidores, defina GUILD_ID para selecionar um. AUTO_REGISTER=false desliga a sincronização. O script manual ainda requer APPLICATION_ID e GUILD_ID.

### Guia rápido

- Comece com /diario, escolha /profissao e use /trabalhar. Cada 100 XP dão um nível. Consulte /perfil, /rank e /temporada. A temporada segue o mês UTC e não apaga os totais.
- A moeda Rin é fictícia e separada por servidor. /pagar usa a carteira. /banco move fundos. /extrato lista movimentos da carteira. /empresa cobra 3.000 Rin na abertura e paga 250 por retirada a cada 24 horas.
- Compre na /loja e anuncie com /anunciar. /oferta compra um anúncio ou cancela o seu. O item fica reservado até a compra ou o cancelamento. Confira o ID antes de confirmar o comando.
- /jogar oferece pedra, papel e tesoura contra a Suzu, pesca, colheita, tesouro, quiz e adivinhação. /partida salva o progresso de velha, memória, forca, batalha naval, 2048 e digitação. Envie o comando sem jogada para começar.
- /ticket abre um canal privado para o autor, bot e administradores. /fechar retira o acesso do autor e conserva o canal. /lembrar tenta enviar uma DM uma vez. Mensagens privadas bloqueadas impedem a entrega.
- /denunciar e /advertir criam registros consultáveis por /casos. Não há notificação automática. /silenciar recebe minutos. /banir e /expulsar agem imediatamente. Verifique a hierarquia. /limpar remove até 100 mensagens recentes. /automod ativa sob demanda a regra nativa de spam se disponível.
- /painel mostra indicadores no Discord. /automacao é opcional. Habilite Server Members Intent no portal antes de usar MEMBER_EVENTS=true. O dono pode selecionar um cargo sem permissões globais. Confira permissões específicas dos canais antes de ativar.

### Operação e recuperação

Use só as permissões requeridas pelos módulos ativos. Tickets exigem gerenciamento de canais e sobrescritas de permissões. A moderação exige as permissões correspondentes do bot. Teste primeiro em servidor reservado.

O banco contém IDs, saldos, perfis, partidas, denúncias, motivos e lembretes. Restrinja acesso ao diretório. As operações econômicas usam transações e recibos de interação por sete dias. O backup local usa a API SQLite, checa a integridade e retém as três últimas cópias no diretório DATABASE_PATH.backups. A rotina roda na inicialização se necessário e a cada 24 horas de execução. Mantenha uma cópia protegida fora da hospedagem.

Para restaurar, pare a Suzu, preserve o diretório completo, copie o snapshot escolhido para um novo caminho vazio e ajuste DATABASE_PATH. Não misture os arquivos WAL antigos. Confira /status, /saldo e /perfil antes de liberar o acesso.

## V0.3 · Perfil e atividade

- /perfil abre Perfil e Atividade. Patrimônio é exclusivo do titular. O ranking usa XP e desempata pelo ID.
- /xp controla atividade por servidor. Por padrão, uma mensagem elegível rende 2 XP por minuto, sem ler ou armazenar conteúdo. A voz rende 4 XP por cinco minutos com pelo menos duas pessoas elegíveis, fora da sala AFK, sem mudo ou surdez. O bot verifica os canais a cada 30 segundos. Desconexão e reinício interrompem a contagem parcial.
- /antiraid ativar exige Gerenciar servidor, MEMBER_EVENTS=true e Server Members Intent. Use um canal privado da equipe onde a Suzu possa falar. Oito entradas em 20 segundos ou quatro contas com menos de sete dias em 30 segundos disparam um alerta e pausam os cargos e boas-vindas da Suzu por cinco minutos. Não há banimentos nem bloqueio de convites. Revise os acessos manualmente.
- /dashboard gera uma página HTML privada com totais e XP mensal, sem dados individuais. Para consultar dados atuais em uma máquina confiável, defina GUILD_ID e LOCAL_PANEL=true e abra http://127.0.0.1:8787/ nessa máquina. Atualize a página para recarregar. A porta é local e não tem login. Não a exponha à internet ou em host compartilhado.

### Negócios

1. /leiloar reserva uma unidade do inventário por uma hora. Consulte /leiloes e use /lance com ID e valor total. O maior lance fica reservado. Se for superado, volta à carteira. Sem comprador, o item retorna ao vendedor.
2. /imovel consultar mostra os preços. Cada usuário pode ter um imóvel. Use receber a cada 24 h para coletar 2% do custo e vender para recuperar 80%. A coleta não acumula.
3. /contratar reserva um salário de um turno. O destinatário usa /contrato listar e aceita ou recusa pelo ID em até 24 horas. O contratante pode cancelar antes do aceite. O próximo /trabalhar em até 24 horas paga o contrato ativo mais próximo do vencimento. A expiração restitui o saldo. Não há aviso automático ao destinatário.
4. A liquidação roda ao iniciar e a cada 15 segundos. O saldo disponível exclui valores reservados. Operações são em Rin fictícios.

Antes de atualizar, preserve uma cópia do banco em diretório persistente. A migração adiciona as tabelas de negócios e atividade sem alterar os saldos existentes. Para voltar à V0.2, use a cópia anterior com a aplicação parada.
