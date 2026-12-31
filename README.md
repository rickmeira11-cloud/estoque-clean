# Gestão Poiema — estoque, igreja e patrimônio

Next.js 16 + Supabase. Publicado na Vercel a cada push em `main`.

## Rodar o app

```bash
npm install
npm run dev
```

Precisa de `.env.local` com as chaves do Supabase (`NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`). Nunca commite esse arquivo.

## APIs

Rotas de `app/api`, autenticacao, formatos e limites: [docs/api.md](docs/api.md). Atualize esse arquivo junto com qualquer mudanca de rota.

## Testes

```bash
npm test            # roda todos uma vez (rápido, ~3 s, sem banco nem internet)
npm run test:watch  # roda de novo a cada alteração
npx vitest run tests/datas.test.ts   # um arquivo só
```

Os testes ficam em `tests/` e cobrem as regras que já deram problema de verdade:
permissões por igreja, datas e fuso de São Paulo, leitura de NF-e, estimativa de
crianças por família, filtros de estoque por depósito, sincronização de membros e leitura
das planilhas (Google Sheets / Apps Script). A lógica vive em `lib/`; ao mexer em uma
regra, escreva o teste ali.

### RLS (banco)

O isolamento por igreja no banco é testado por SQL, em `supabase/tests/rls_user_churches.sql`.
Rode no SQL Editor do Supabase: o script termina com um erro proposital
(`RESULTADO …`), o que desfaz tudo. O cabeçalho do arquivo diz o resultado esperado.

## Verificação automática (GitHub Actions)

`.github/workflows/ci.yml` roda `npm test` e `npm run build` em todo push e pull request para
`main`. Falha aparece como ❌ no commit.

**Para realmente bloquear o deploy**, ligue duas coisas no GitHub/Vercel (uma vez):
1. GitHub → Settings → Branches → regra para `main` → *Require status checks to pass* → `testes-e-build`
   (só vale para pull requests; push direto em `main` não é barrado).
2. Vercel → Project → Settings → Git → *Deployment Checks* / "Ignored Build Step", exigindo o check do GitHub.

Sem isso o CI avisa, mas a Vercel publica em paralelo.
