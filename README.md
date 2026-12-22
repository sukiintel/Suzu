# suzu. · Foundation

Bot modular para Discord em português brasileiro. Versão 0.1.0-alpha.

## Comandos

As respostas ficam visíveis apenas para quem executou o comando.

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

1. Crie uma aplicação no Discord Developer Portal e instale o bot no servidor de teste com os escopos bot e applications.commands. Permita visualizar o canal, enviar mensagens e incorporar links. Apenas o intent Guilds é usado.
2. Use as variáveis do painel ou copie .env.example para .env localmente. Defina DISCORD_TOKEN com o token do bot, APPLICATION_ID com o ID da aplicação e GUILD_ID com o ID do servidor. Mantenha o token fora do Git, dos logs e de mensagens.
3. Para registrar os comandos no servidor indicado, execute npm run register. Repita quando as definições mudarem. O registro atualiza comandos por nome, preserva os demais e não remove nomes antigos. Em caso de falha parcial, corrija a configuração e repita.
4. Execute npm start. Teste /ajuda com e sem Gerenciar servidor. Altere o tema e reinicie para verificar /suzu.

## FadeHost

Confira a versão com node -v e use a pasta que contém package.json. Para execução, instale com npm ci --omit=dev --ignore-scripts e use npm start. Se o painel exigir o arquivo de entrada, use src/index.ts com Node compatível e as variáveis fornecidas pelo painel. O registro é uma operação separada.

DATABASE_PATH aponta por padrão para ./data/suzu.sqlite. Use um diretório gravável e persistente, preservado nas atualizações. Rode uma única instância. Para uma cópia offline, encerre o processo normalmente antes de copiar o diretório inteiro, incluindo arquivos WAL existentes. A versão do Node, a persistência e o consumo de memória precisam ser verificados no plano contratado.

## Estrutura

- src/index.ts conecta o cliente, encaminha interações e fecha o banco ao encerrar.
- src/config.ts valida o ambiente e limita os campos de erro registrados pelo Pino. LOG_LEVEL aceita debug, info, warn ou error.
- src/commands.ts reúne definições, permissões e apresentação dos comandos.
- src/database.ts guarda apenas o ID do servidor e o tema em SQLite com WAL.
- src/register.ts registra comandos por servidor mediante execução explícita.

Economia, perfis, moderação, ranking e jogos estão previstos para versões futuras. O workflow não publica o bot.
