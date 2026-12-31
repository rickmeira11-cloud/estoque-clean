# APIs do app (`app/api`)

Convencoes: respostas em JSON; `ok: false` + `error` nos erros. Nenhuma rota devolve segredo. Rotas de cron respondem a
`GET` com `Authorization: Bearer CRON_SECRET` (a Vercel envia sozinha) e tambem aceitam `POST` de admin logado.
Agendamento em `vercel.json`. Ao criar ou mudar uma rota, **atualize este arquivo no mesmo commit**.

## Relatorios publicos (link secreto)

### `POST /api/p/dados` — sem login
Le um relatorio a partir do link secreto (`/p#<token>`; o token fica no fragmento da URL e vai no corpo, nunca na URL).
Corpo (maximo 2000 caracteres): `{ "token": "<43 caracteres base64url>", "relatorio": "<nome>", "inicio"?: "AAAA-MM-DD", "fim"?: "AAAA-MM-DD" }`.
- `relatorio`: `indice` (so valida o link e devolve a meta), `estoque_saldo`, `estoque_movimentacoes`, `patrimonio_resumo`, `presenca_cultos`,
  `igreja_membros`, `igreja_ministerios`, `igreja_grupos`, `igreja_eventos`. Precisa estar no escopo do link.
- Periodo (`inicio`/`fim`, ate 366 dias) so vale em `estoque_movimentacoes`, `presenca_cultos` e `igreja_eventos`; nos demais e ignorado.
  Em `igreja_eventos` o padrao e o mes corrente.
- A igreja, o escopo e a validade vem do link no banco; o pedido nunca escolhe a igreja.
- `200`: `{ ok: true, meta: { igreja, nome, escopo, expira_em }, relatorio, dados }` (`indice` devolve so `ok` e `meta`).
- `404 { ok: false, error: "indisponivel" }`: link inexistente, expirado, revogado, fora do escopo, token mal formado ou limite por IP excedido (mesma resposta para todos).
- `400 requisicao_invalida`, `503 erro_temporario`, `500 servidor_mal_configurado`.
- Cabecalhos sempre privados: `no-store`, `noindex`, `no-referrer`, `nosniff`.
- Os relatorios da Igreja devolvem **so contagens**: sem nome de pessoa, telefone, e-mail, endereco ou id. Categorias com menos de 5 pessoas
  (bairro, faixa etaria, ministerio) vem somadas em "Outros". O relatorio de 2ou+ mostra o **nome de cada 2ou+** (pode ser o de quem hospeda).

### `POST /api/relatorios-publicos` — admin (vinculado a igreja) ou super_admin
Cria um link. Corpo: `{ church_id, nome (1-80), escopo: [<relatorios>], dias (1-90) }`. Devolve `{ ok: true, id, token }`;
o token so aparece nesta resposta (no banco fica so o hash). Um link ativo por igreja. Exige mesma origem.

### `PATCH /api/relatorios-publicos/:id` — admin
Corpo `{ "acao": "revogar" }` ou `{ "acao": "renovar", "dias": 1-90 }`. Revogar: `{ ok: true }`. Renovar: `{ ok: true, expira_em }`.

A tela de administracao e `/admin/relatorios-publicos`; o painel publico e `/p`.

## Notificacoes push

### `POST /api/push` — admin ativo vinculado a igreja, ou cron
Envia push. Corpo `{ title (obrigatorio, ate 100), body (ate 300), tag?, userId?, url? }`; `url` so aceita caminho do proprio app.
Devolve `{ ok, sent, failed }`. Inscricoes mortas (404/410) sao removidas. So envia para endpoints de servicos de push conhecidos (ver PUT).

### `PUT /api/push` — qualquer membro ativo da igreja
Registra a inscricao do proprio usuario. Corpo `{ subscription: { endpoint, keys: { p256dh, auth } } }`.
**O `endpoint` precisa ser `https`, sem usuario/senha, porta padrao e de um destes hosts:** `fcm.googleapis.com`, `android.googleapis.com`,
`updates.push.services.mozilla.com` (e subdominios de `push.services.mozilla.com`), `web.push.apple.com` (e `*.push.apple.com`),
`*.notify.windows.com`. Qualquer outro retorna `400 Inscricao invalida` (evita que o servidor faca requisicao a um destino escolhido pelo usuario).

## NF-e

### `GET /api/nfe?chave=<44 digitos>` — usuario logado, ativo e vinculado a igreja
Tenta baixar o XML da nota no portal da SEFAZ. `chave` precisa ter exatamente 44 digitos (senao `400`). Sem login: `401`.
`200 { xml }` quando a SEFAZ entrega; `422 { error }` orientando o upload manual (o portal costuma exigir autenticacao).

## Sincronizacoes e jobs (cron em `vercel.json`)

| Rota | Quem chama | O que faz |
|---|---|---|
| `/api/members/sync` (07:00) | cron ou admin | Sincroniza membros da planilha (Apps Script, Google Sheets API ou CSV publicado, nessa ordem de prioridade) |
| `/api/events/sync` (07:15) | cron ou admin | Sincroniza eventos a partir do calendario (mural) |
| `/api/whatsapp` (07:30) | cron (`CRON_SECRET`) | Alerta de estoque/validade, com envio de push |
| `/api/patrimonio/sync-planilha` | admin vinculado | Importa a planilha de patrimonio (`PATRIMONIO_SHEET_CSV_URL`) |
| `/api/eventos-recorrentes` (07:45 UTC, segunda e sexta) | cron ou admin | Cria os eventos das regras de `/admin/eventos-recorrentes` para os proximos 7 dias (ou `lead_days`, se maior). Idempotente: ignora evento que ja existe com o mesmo nome e data. Avisa por WhatsApp o que criou |

## Usuarios e senha

- `POST /api/usuarios` — admin/super_admin ativo: cria usuario (`name`, `email`, `church_id`, papel), com troca de senha obrigatoria no primeiro acesso.
- `DELETE /api/usuarios` (corpo `{ userId }`) — admin/super_admin ativo: desativa um usuario com vinculo a uma igreja do chamador. A desativacao vale para todas as igrejas.
- `POST /api/trocar-senha` — usuario logado troca a propria senha.
