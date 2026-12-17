# Stardew Companion

Site pessoal para acompanhar uma fazenda de Stardew Valley 1.6 em co-op,
jogada no Nintendo Switch 2. Um usuário marca o progresso de todos os jogadores.
Especificação completa: docs/PROJETO.md (ler antes de qualquer tarefa).

## Stack
Vite + React + TypeScript, Tailwind, React Router, Dexie (IndexedDB) com
useLiveQuery, zod, vite-plugin-pwa, Vitest. Sem backend e sem biblioteca de estado.

## Regras
- Interface em português do Brasil; código e nomes de variáveis em inglês.
- Não há save importado: todo progresso é marcado pelo usuário, com o site
  aberto no celular ao lado do Switch. Cada marcação cabe em um toque.
- Co-op: o que é da fazenda e o que é de cada jogador fica só em src/lib/coop.ts.
  Marcações por jogador vão para o jogador ativo.
- Pacotes: só o conjunto padrão (a fazenda não usa pacotes remixados).
- Spoilers: só mostrar conteúdo liberado, decidido em src/lib/spoilers.ts.
- Dados do jogo só em src/data/<versão>/, gerados por scripts/build-game-data.ts
  a partir da Stardew Valley Wiki, com cache e correções em overrides.json.
  Nunca digitar dados do jogo à mão nos componentes.
- Nomes em português iguais aos do jogo; itens sem nome vão para o relatório.
- Crédito à Stardew Valley Wiki (CC BY-NC-SA 3.0) no rodapé. Ícones do jogo
  (arte © ConcernedApe) só carregados direto da wiki pelo navegador, nunca
  copiados para o repositório; com opção para desligar em Configurações.
  Sem retratos.
- Dados do jogo (só leitura) e progresso do usuário (Dexie) nunca se misturam.
- Lógica de datas do jogo só em src/lib/calendar.ts (28 dias por estação,
  4 estações; o dia 1 de cada estação é segunda-feira).
- Os JSON gerados são validados com zod (schemas em src/data/schema.ts);
  npm run data falha se algum dado não bater com o schema.
- Esquema do Dexie versionado (db.version(n)) com migração; nunca apagar
  progresso do usuário ao mudar o esquema.
- Mobile first: testar em 375 px de largura.

## Comandos
npm run dev | npm test | npm run e2e | npm run build | npm run data (-- --refresh ignora o cache)

O script de dados usa curl (o Cloudflare da wiki bloqueia o fetch do Node) e lê
também pt.stardewvalleywiki.com para nomes de pacotes e salas.

## Antes de concluir uma tarefa
npm test, npm run e2e e npm run build sem erros, e os critérios de aceite do módulo
(docs/PROJETO.md) conferidos um a um (os testes em e2e/ cobrem os do MVP).
