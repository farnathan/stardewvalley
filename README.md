# Stardew Companion

Site pessoal para acompanhar uma fazenda de Stardew Valley 1.6 em co-op (Nintendo Switch 2),
usado no celular ao lado do console. Especificação: [docs/PROJETO.md](docs/PROJETO.md).

## Comandos

```bash
npm install
npm run dev                  # site local
npm test                     # testes (Vitest)
npm run e2e                  # testes no navegador (Playwright, tela de 375 px)
npm run build                # build de produção em dist/
npm run data                 # gera src/data/1.6/ a partir da wiki (usa scripts/cache/)
npm run data -- --refresh    # busca tudo de novo na wiki
```

`npm run data` precisa de `curl` (vem no macOS, Linux e Windows 10+): o Cloudflare da wiki
bloqueia o `fetch` do Node. O relatório sai em [scripts/report.md](scripts/report.md) e as
correções à mão ficam em [scripts/overrides.json](scripts/overrides.json).

## Progresso e backup

Todo o progresso fica no navegador (IndexedDB). Em Configurações → Backup dá para salvar um
arquivo JSON ou gerar um link/QR code que leva o progresso para outro aparelho (o backup vai
comprimido no fragmento `#backup=` da URL e não passa por servidor).

## Publicação

Cada push e pull request roda os testes (Vitest e Playwright). No branch padrão, se passarem,
o site é publicado no GitHub Pages (`.github/workflows/deploy.yml`). Na Vercel: importar o repositório, sem configuração extra.

## Créditos

Dados do jogo da [Stardew Valley Wiki](https://stardewvalleywiki.com), licença
[CC BY-NC-SA 3.0](https://creativecommons.org/licenses/by-nc-sa/3.0/). Sem retratos nem ícones do jogo.
