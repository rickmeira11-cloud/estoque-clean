<!-- BEGIN:nextjs-agent-rules -->
# This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` before writing any code. Heed deprecation notices.
<!-- END:nextjs-agent-rules -->

## Verificacao e migrations

- Antes de entregar: `npx tsc --noEmit`, `npm test` e `npm run build` (o CI roda os tres).
- Mudancas de banco entram por migration em `supabase/migrations/`, com rollback no cabecalho e teste em `supabase/tests/` (rollback). Siga o fluxo de `supabase/migrations/README.md`: aplicar com `apply_migration`, corrigir a versao em `schema_migrations` para o prefixo do arquivo e regenerar `lib/supabase/database.types.ts`.
