# RPG Vida Real

App de hábitos em formato de RPG, instalável no celular (PWA). Tudo roda no navegador e o progresso fica salvo no aparelho.

- `index.html`: o app inteiro (herói, missões, XP, histórico, conquistas, loja, ajustes)
- `sw.js`: funcionamento offline e recebimento dos chamados (push)
- `manifest.webmanifest` e `icons/`: instalação na tela inicial
- `.github/workflows/chamados.yml` e `scripts/enviar-chamado.mjs`: envio agendado dos chamados com o app fechado (Web Push via GitHub Actions)

Segredos do repositório usados pelos chamados: `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `PUSH_SUBSCRIPTIONS`.
