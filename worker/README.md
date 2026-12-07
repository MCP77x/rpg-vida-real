# Agendador dos chamados (Cloudflare Workers, grátis)

Manda o aviso do RPG Vida Real na hora certa, mesmo com o app fechado.

- Roda a cada minuto (Cron Trigger) e manda um Web Push para cada horário cadastrado.
- As chaves do push são criadas aqui dentro na primeira vez e ficam guardadas no próprio agendador (Durable Object). Ninguém precisa copiar chave.
- O app manda sozinho os horários quando você liga os avisos ou muda uma missão.

## Como colocar no ar (uma vez)
1. Crie uma conta grátis no Cloudflare.
2. Workers & Pages > Create > Import a repository > conecte o GitHub e escolha este repositório.
3. Em Root directory (configurações avançadas), escreva `worker`. Mantenha o nome do projeto `rpg-vida-real`. Deploy.
4. Copie o endereço do worker (termina em `.workers.dev`).
5. No app: Ajustes > Chamados do RPG > cole o endereço > Ligar avisos com o app fechado > Testar com o app fechado.

Tudo cabe no plano grátis: 1 cron, 1 Durable Object com SQLite, poucas requisições por dia.
