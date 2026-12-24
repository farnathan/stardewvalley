# Projeto: Stardew Companion — site para acompanhar o jogo

Dec 16, 2026 · @Produtos EcoAdventure

## Visão geral

O Stardew Companion é um site pessoal que mostra, todo dia de jogo, o que fazer a seguir: quem faz aniversário, o que plantar, o que falta para os pacotes do Centro Comunitário e quais presentes agradam cada aldeão. Como o jogo roda no Nintendo Switch 2, o progresso é marcado no próprio site, pensado para o celular ao lado do console: um toque por marcação e um botão para avançar o dia.

- **Público:** uma fazenda em co-op no Switch 2 (você e mais uma pessoa; o site aceita até 8 jogadores). Só você marca o progresso, inclusive o dos outros jogadores. Sem login e sem servidor.
- **Versão do jogo:** dados da versão 1.6. A atualização 1.7 foi anunciada em fevereiro de 2026, ainda sem data de lançamento, então os dados do jogo ficam versionados para trocar sem mexer no código.
- **Idioma:** os nomes no site são exatamente os que aparecem no seu Switch em português, com o nome em inglês como busca alternativa (a maioria dos guias usa o nome em inglês).
- **Sem spoilers:** ligado por padrão. O site só mostra conteúdo do ano e da estação em que você está e das áreas que você marcou como liberadas (minas, caverna da caveira, deserto, ilha).
- **Princípios:** funciona offline (PWA), tudo fica no navegador (IndexedDB) e carrega rápido no celular para usar como segunda tela enquanto joga.

## Módulos e funcionalidades

O MVP vem em duas fases. A Fase 1 é só consulta (Hoje, Aldeões e Calendário) e já ajuda no primeiro dia, sem marcar nada. A Fase 2 traz a marcação (pacotes, presentes e notas). Ferramentas e coleções entram nas fases 3 e 4. Na coluna Escopo, "Fazenda" é o progresso compartilhado no co-op e "Por jogador" é registrado separado para cada um.

| Módulo | O que faz | Escopo | Fase |
| --- | --- | --- | --- |
| Hoje (painel) | Data do jogo; clima de amanhã com um toque (a previsão da TV); aniversário do dia com presentes sugeridos; festival; notas do dia | Fazenda | Fase 1 |
| Aldeões | Aniversário e presentes por gosto (amados, apreciados, odiados); na Fase 2, corações e contador de 2 presentes por semana | Por jogador | Fases 1 e 2 |
| Calendário | Grade de 28 dias por estação com aniversários e festivais; clique no dia mostra o que preparar | Fazenda | Fase 1 |
| Pacotes do Centro Comunitário | Pacotes padrão de cada sala; itens com quantidade e qualidade, onde obter, recompensa e progresso; aba "Dá para hoje" com o que falta e dá para conseguir hoje (estação e clima registrado) | Fazenda | Fase 2 |
| Notas | Tarefas por dia do jogo, com jogador responsável opcional ("comprar 5 sementes de morango no Festival do Ovo") | Fazenda | Fase 2 |
| Busca global | Digitar um item e ver: onde conseguir, quem ama, quais pacotes e receitas usam | Fazenda | Fase 3 |
| Cultivos | Estação, dias até colher, rebrota, preço de venda, lucro por dia; calculadora "ainda dá tempo de plantar até o dia 28?" com fertilizante; aviso no painel Hoje dos últimos dias para plantar cada cultura; "Plantei hoje" (campo ou estufa) registra o plantio e o painel Hoje avisa a colheita, com "Colhi" em um toque; a profissão Agricultor fica guardada por jogador | Fazenda | Fase 3 |
| Peixes | Local, horário, clima e estação; filtro "pescável agora" usando o clima registrado; lista do que falta | Por jogador | Fase 3 |
| Coleções | Museu (da fazenda); itens enviados e receitas (por jogador) | Misto | Fase 4 |
| Perfeição | Painel com os percentuais de cada requisito de perfeição; níveis de habilidade de cada jogador com o que o próximo nível libera (o Guia de layout usa o nível de Cultivo) | Fazenda | Fase 4 |
| Guia de layout | Aspersores por nível (alcance, receita, com e sem bico de pressão), estufa 12×10 com o melhor arranjo de cada nível, as 18 árvores frutíferas na volta (e os aspersores da borda que esperam elas crescerem) e o que plantar nela, e uma área própria (largura × altura) com aspersores, espantalhos e material necessário; áreas salvas com nome e o material somado | Fazenda | Extra |
| Sorte do dia | No Hoje: toque na previsão do Vidente (TV); mostra a mensagem, o que fazer em cada previsão, comidas com sorte e o que a sorte afeta (luck.json) | Por jogador | Extra |
| Árvores frutíferas | No Hoje: "Plantei uma muda hoje" (árvore, qualidade, quantidade, estufa); dias até crescer (28, ou 14/10/6 com muda prata/ouro/irídio, fruit-trees.json) e se já dá fruta na estação; Banana e Manga só com a Ilha liberada | Fazenda | Extra |
| Presentes da semana | No Hoje: quem ainda pode ganhar presente, com 2 sugestões em um toque, quando a semana recomeça, aniversários; "Aniversário amanhã · guarde um presente"; itens dos pacotes que saem com a estação | Por jogador | Extra |
| Áreas | O que é cada área (Minas, Deserto, Oásis, Caverna da Caveira, Esgotos, Ilha Gengibre, Vulcão), sementes do Oásis, armas por área e comidas para curar e com bônus (areas.json), respeitando o modo sem spoilers; andar do elevador das Minas (da fazenda) com o próximo baú de recompensa e o selo "já dá" nas armas | Fazenda | Extra |
| Festivais: comprar e levar | No cartão do festival (Hoje): itens da loja do festival (ouro ou estrelas, selo "pacote"), o que levar para a sopa do Luau, o display da Feira e o presente da Estrela de Inverno (festivals.json) | Fazenda | Extra |
| Barril ou jarra | Regras do barril e da jarra (artisan.json), ponto de virada por item e por dia de máquina, e cada fruta ou legume da estação com o que rende em cada máquina; profissão Artesão (+40%, menos óleo e café) por jogador | Fazenda | Extra |
| Lista de compras | Sementes dos cultivos que faltam nos pacotes, próxima melhoria de cada ferramenta (jogador ativo) e material das áreas salvas | Fazenda e por jogador | Extra |
| Ferramentas | Nível de cada ferramenta (enxada, picareta, machado, regador, peneira, lixeira), custo da próxima melhoria e do que falta; "Deixei com o Clint hoje" e o painel Hoje avisa quando buscar (pula dia de festival com a loja fechada) | Por jogador | Extra |

**Critérios de aceite do MVP** (o que define "pronto" para o Claude Code)

- Hoje: no aniversário de um aldeão, o cartão mostra o nome e até 3 presentes amados, sem itens de áreas não liberadas.
- Hoje: avançar o dia em Inverno 28 leva a Primavera 1 do ano seguinte, e o clima registrado vale só para o dia seguinte.
- Aldeões: tocar em um presente marca para o jogador ativo; um terceiro presente na mesma semana é bloqueado, exceto no aniversário do aldeão.
- Aldeões: o contador semanal de cada jogador zera no domingo do jogo.
- Calendário: as 4 estações mostram os 28 dias com todos os aniversários e festivais dos dados.
- Pacotes: marcar o último item exigido conclui o pacote e mostra a recompensa; nos pacotes com mais itens do que vagas, qualquer combinação que preencha as vagas conta.
- Geral: cada marcação leva um toque e funciona sem internet numa tela de 375 px.

## Arquitetura

*Diagram: Tudo roda no navegador; dados da wiki e seu progresso ficam separados (arquitetura · dados da wiki e progresso da fazenda)*

A linha de cima roda só quando o jogo muda de versão; a de baixo é você marcando o que fez no dia, e as telas cruzam os dois lados pelo ID do item.

## Stack técnica e estrutura de pastas

Site estático em React com TypeScript, sem backend: hospeda de graça e roda offline no celular.

| Camada | Escolha | Por quê |
| --- | --- | --- |
| Build | Vite | Rápido, padrão atual, o Claude Code conhece bem |
| UI | React + TypeScript | Tipos evitam erros com centenas de itens e IDs |
| Estilo | Tailwind CSS | Layout responsivo rápido; tema de cores "fazenda" fica num arquivo só |
| Rotas | React Router | Uma rota por módulo |
| Persistência | Dexie (IndexedDB) | Guarda progresso e saves importados no navegador |
| Atualizar as telas | useLiveQuery (dexie-react-hooks) | As telas se atualizam sozinhas quando o progresso muda, sem outra biblioteca de estado |
| Leitura do save | fast-xml-parser | Fora do plano: só serve se a fazenda um dia for para o PC |
| Offline | vite-plugin-pwa | Instala no celular como app |
| Testes | Vitest | Regras de cálculo (datas, presentes, co-op) e validação dos JSON do jogo com zod a cada geração |
| Hospedagem | Vercel, Netlify ou GitHub Pages | Grátis para site estático; publicado já na Fase 0 para usar no celular desde o início |

**Origem dos dados do jogo.** Os dados estruturados (itens, cultivos, peixes, aldeões, pacotes, gostos de presentes, festivais) vêm da Stardew Valley Wiki, coletados por um script pela API do MediaWiki e convertidos nos JSON enxutos que o site usa. O script guarda as respostas em cache e tem um arquivo de ajustes (overrides.json) para corrigir à mão qualquer dado errado. Antes de montar o resto do projeto, a Fase 0 faz um teste pequeno: um aldeão, um pacote e um peixe saindo corretos em JSON. Se a coleta se mostrar trabalhosa demais, o plano B é montar à mão só os dados do MVP (aldeões, festivais e pacotes), conferidos contra a wiki.

**Nomes.** Os nomes em português vêm das páginas em português da wiki. O relatório da Fase 0 lista os itens sem nome em português, e você completa esses nomes no overrides.json conforme aparecem no seu Switch.

**Licença.** O texto da wiki é licenciado em CC BY-NC-SA 3.0, mas imagens e arte do desenvolvedor ficam fora dessa licença. Para um site pessoal sem fins comerciais, basta dar crédito à wiki no rodapé. Decisão (dez/2026): os ícones do jogo são carregados direto da wiki pelo navegador (não ficam no repositório), com crédito à ConcernedApe e opção para desligar; retratos continuam de fora.

```
stardew-companion/
  CLAUDE.md
  docs/PROJETO.md            # este documento exportado
  scripts/
    build-game-data.ts       # wiki -> src/data/1.6/*.json + relatório
    cache/                   # respostas da wiki (fora do git)
    overrides.json           # correções e nomes em português
  src/
    data/1.6/                # items, crops, fish, villagers, bundles, festivals
    lib/
      calendar.ts            # datas do jogo, semanas, festivais
      coop.ts                # o que é da fazenda e o que é de cada jogador
      spoilers.ts            # o que já está liberado
      crops.ts               # dias de crescimento, "ainda dá tempo"
      gifts.ts               # limite semanal, melhores presentes
    db/                      # Dexie: tabelas e hooks com useLiveQuery
    features/
      today/  bundles/  villagers/  calendar/
      search/  crops/  fish/  collections/  notes/
    components/              # cartões, seletor de jogador, chips de estação
    routes.tsx
  tests/
```

## Modelo de dados

São duas camadas que nunca se misturam: os dados do jogo (só leitura, versionados por versão do jogo) e o seu progresso (guardado no navegador, ligado a um save). Todo item é referenciado pelo ID qualificado do jogo, como (O)24, para o save e os dados baterem.

**Dados do jogo** (arquivos JSON em src/data/1.6/)

| Entidade | Campos principais |
| --- | --- |
| Item | id, nomePt, nomeEn, categoria, preço, fontes (loja, coleta, pesca, criação) |
| Cultivo | sementeId, colheitaId, estações, dias por fase, rebrota em dias, tipo (canteiro, trelliça, árvore) |
| Peixe | itemId, locais, estações, clima, horário início e fim, dificuldade |
| Aldeão | id, nome, aniversário (estação, dia), casável, presentes (amados, apreciados, neutros, desgostados, odiados) |
| Pacote | id, sala, nome, itens (itemId, quantidade, qualidade mínima), quantos itens bastam, recompensa |
| Festival | estação, dia, nome, local, horário |
| Receita | id, tipo (cozinha ou criação), ingredientes, como desbloqueia |
| Meta | versãoDoJogo, idioma, geradoEm |

**Progresso** (tabelas Dexie)

| Tabela | Campos principais |
| --- | --- |
| fazendas | id, nome, data atual (ano, estação, dia), clima de amanhã, áreas liberadas |
| jogadores | fazendaId, id, nome, cor; um deles marcado como você |
| pacotes | fazendaId, pacoteId, posições entregues, concluído |
| amizades | fazendaId, jogadorId, aldeãoId, corações, presentes na semana, presente hoje |
| colecoes | fazendaId, jogadorId (vazio quando é da fazenda, como o museu), tipo, itemId, quantidade |
| notas | fazendaId, jogadorId opcional, data do jogo, texto, feita |
| ajustes | idioma, modo sem spoilers, fazenda ativa, jogador ativo |

O jogador ativo fica no topo da tela e troca com um toque; tudo que é por jogador é marcado para ele. A regra de quais dados são da fazenda e quais são de cada jogador fica num só arquivo (src/lib/coop.ts), conferida na wiki durante a Fase 0. O esquema do Dexie é versionado desde a primeira tabela, para que mudanças futuras migrem os dados sem apagar o seu progresso.

## Importação do arquivo de save (fora do plano)

No Switch 2 o save fica no console, sem um jeito oficial de copiá-lo para o computador. Por isso este projeto não tem importação de save, e o site funciona só com marcação manual. Se a fazenda um dia for para o PC, a importação pode virar uma fase nova: o save é um XML gravado quando o personagem dorme, e um leitor no navegador preencheria data, amizades, pacotes e coleções de uma vez.

## Telas e navegação

O site abre sempre no painel Hoje, com o seletor de jogador no topo. No celular, uma barra inferior leva a Hoje, Pacotes, Aldeões, Calendário e Buscar, e o resto fica no menu.

| Rota | Tela | Elementos principais |
| --- | --- | --- |
| / | Hoje | Data do jogo com botões +1 e −1 dia; clima de amanhã em um toque; cartão do aniversariante com os presentes amados; festival de hoje ou do próximo dia; notas do dia. Na Fase 3, os presentes passam a vir ordenados pelos mais fáceis de conseguir na estação, e entram as culturas com prazo para plantar |
| /pacotes | Pacotes | Salas em abas; cada pacote como cartão com barra de progresso; item clicável mostra onde obter e se é da estação atual |
| /aldeoes | Aldeões | Grade com corações e presentes da semana do jogador ativo; filtros: casáveis, aniversário nesta estação, sem presente esta semana |
| /aldeoes/:id | Aldeão | Aniversário, lista completa de presentes por gosto, histórico de corações |
| /calendario | Calendário | 28 dias por estação, troca de estação em abas, ícones de aniversário e festival |
| /buscar | Busca | Campo único, resultados agrupados: item, aldeão, peixe, cultura |
| /cultivos | Cultivos | Tabela ordenável por lucro por dia; calculadora de prazo |
| /guia | Guia de layout | Abas: aspersores, estufa e minha área; o mapa é calculado no aparelho (src/lib/sprinklers.ts) a partir de layouts.json |
| /barril | Barril ou jarra | Abas por estação; regras e ponto de virada no topo |
| /compras | Lista de compras | Sementes, melhorias e material, com links para Pacotes, Ferramentas e Guia |
| /areas | Áreas | Um cartão por área liberada; as fechadas aparecem só com a dica de como abrir |
| /ferramentas | Ferramentas | Uma ferramenta por cartão: nível em um toque, próxima melhoria e botão do Clint |
| /peixes | Peixes | Filtro "pescável agora" pela hora, clima e local |
| /colecoes | Coleções | Abas: museu, enviados, receitas |
| /config | Configurações | Criar e trocar de fazenda; jogadores; áreas liberadas e modo sem spoilers; backup em JSON e, mais tarde, link ou QR code para levar o progresso a outro aparelho |

Visual: paleta de tons terrosos e verdes, ícones de estação (Primavera, Verão, Outono, Inverno) em cores fixas e texto grande o bastante para ler de relance com o jogo aberto.

## Roadmap em fases

*Diagram: O site ajuda já na Fase 1, antes de você marcar qualquer coisa (roadmap · 5 fases, 4 critérios para avançar)*

Cada fase é uma sessão do Claude Code com o prompt da seção seguinte.

## Como desenvolver no Claude Code

Uma fase por sessão, começando pelo modo de planejamento: o Claude Code propõe o plano, você aprova e ele implementa e testa.

**Preparação**

1. Crie a pasta stardew-companion e rode git init.
2. Exporte este documento em Markdown e salve como docs/PROJETO.md.
3. Crie o CLAUDE.md abaixo na raiz.
4. Abra a pasta no Claude Code. Não precisa do jogo no computador: os dados vêm da wiki pelo script da Fase 0.

**CLAUDE.md**

```markdown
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
npm run dev | npm test | npm run build | npm run data

## Antes de concluir uma tarefa
npm test e npm run build sem erros, e os critérios de aceite do módulo
(docs/PROJETO.md) conferidos um a um.
```

**Prompts por fase** (um por sessão)

1. Fase 0: "Leia docs/PROJETO.md e o CLAUDE.md. Primeiro, um teste: escreva um script mínimo que tire da Stardew Valley Wiki um aldeão (aniversário e presentes), um pacote do Centro Comunitário e um peixe, e mostre o JSON. Só depois que eu aprovar: monte o projeto com a stack, as rotas vazias, a barra de navegação e o tema, e amplie o script para aldeões, festivais e pacotes padrão, com cache, validação dos JSON com zod e um relatório de contagens e de nomes sem tradução. Por fim, publique na Vercel para eu abrir no celular."
2. Fase 1: "Implemente a parte de consulta: painel Hoje, Aldeões e Calendário, com fazenda, jogadores, data do jogo, clima de amanhã e modo sem spoilers. Siga os critérios de aceite e escreva testes para src/lib/calendar.ts e src/lib/spoilers.ts. Deixe o site instalável no celular e funcionando sem internet (PWA)."
3. Fase 2: "Comece pelo backup e restauração em JSON nas Configurações. Depois implemente a marcação: Pacotes, presentes e corações por jogador, e Notas. Siga os critérios de aceite e escreva testes para src/lib/gifts.ts e src/lib/coop.ts."
4. Fase 3: "Amplie o script de dados para itens, cultivos e peixes. Depois adicione Busca global, Cultivos com calculadora de prazo e Peixes com filtro 'pescável agora'."
5. Fase 4: "Adicione Coleções, painel de Perfeição e um link ou QR code para levar o backup a outro aparelho."

Dicas: peça para ele mostrar o plano antes de codar, revise o resultado no navegador ao fim de cada fase e faça um commit por fase concluída.

## Riscos e decisões

Sem acesso ao save, os dois riscos principais são a qualidade dos dados vindos da wiki e o cansaço de marcar tudo à mão.

| Risco | Efeito | Decisão |
| --- | --- | --- |
| Coleta da wiki mais difícil que o previsto | Fase 0 trava antes de qualquer tela | Teste com 1 aldeão, 1 pacote e 1 peixe antes de tudo; plano B: dados do MVP montados à mão e conferidos |
| Dado da wiki errado ou incompleto | Presente errado, pacote impossível de fechar | Relatório de contagens (ex.: todo aldeão tem aniversário) e correções em overrides.json |
| Pacotes remixados (não é o caso desta fazenda) | Site mostra pacotes que você não tem | A fazenda usa pacotes padrão; o modo remixado só entra se vocês começarem outra fazenda com ele |
| Nomes diferentes dos do jogo | Você não acha o item que está vendo na tela | Nomes da wiki em português; os que faltarem, você completa a partir do relatório |
| Regras do co-op (o que é da fazenda ou de cada um) | Progresso de um jogador marcado para o outro | Regra centralizada em src/lib/coop.ts e conferida na wiki na Fase 0 |
| Marcar tudo à mão cansa | Site abandonado depois de uma semana | Fase 1 útil sem marcar nada; depois, um toque por marcação e marcações que se propagam (pacote completo marca seus itens) |
| Atualização 1.7 muda itens e regras | Site desatualizado | Dados em src/data/\<versão>; rodar o script de novo quando a wiki atualizar |
| Licença da wiki (CC BY-NC-SA 3.0) | Uso comercial proibido; imagens do jogo não estão incluídas | Site pessoal, crédito à wiki no rodapé; ícones carregados da wiki (não copiados), com opção para desligar; sem retratos |
| Progresso só no navegador de um aparelho | Celular e PC mostram progressos diferentes; limpar o navegador apaga tudo | Backup e restauração em JSON desde a Fase 2, quando a marcação começa; na Fase 4, link ou QR code para levar o backup |

Plataforma definida: Nintendo Switch 2, fazenda em co-op com 2 jogadores e pacotes padrão, e só você marca o progresso. Por isso não há importação de save nem sincronização online no plano.
