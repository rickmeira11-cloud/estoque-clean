# Migrations

Os arquivos aqui seguem `AAAAMMDDNNNNNN_nome.sql` (data + sequencia do dia). A versao registrada em
`supabase_migrations.schema_migrations` deve ser **igual ao prefixo do arquivo**, e o nome igual ao do arquivo.
O `Supabase Preview` falha quando banco e arquivos divergem.

## Fluxo para uma migration nova

1. Crie o arquivo em `supabase/migrations/` com a proxima sequencia (veja o maior prefixo existente) e deixe o rollback documentado no cabecalho.
2. Escreva/estenda o teste em `supabase/tests/` e rode-o com rollback (o bloco termina em `raise exception`) antes e depois de aplicar.
3. Aplique com `apply_migration`, usando o mesmo nome do arquivo (sem o prefixo).
4. **Corrija a versao.** `apply_migration` grava um carimbo de data e hora (ex.: `20261217131230`), nao o prefixo do arquivo.
   Depois de aplicar, acerte a linha (usado na Migration E):

   ```sql
   update supabase_migrations.schema_migrations
   set version = '20261217000020'
   where name = 'rls_store_vinculo_ativo_e' and version <> '20261217000020';
   ```

   Confirme: `select version, name from supabase_migrations.schema_migrations order by version desc limit 3;`
5. Rode `npm test` e `npm run build`, faca o commit e confira o CI (`testes-e-build` e `Supabase Preview`).

## Ordem importa: members_edit_permissions x revoke_anon_gestoque

`20261118000004_members_edit_permissions.sql` concede `select` em `public.members` a `anon`.
`20261216000007_revoke_anon_gestoque.sql` revoga isso. Os arquivos so sao seguros **nesta ordem**:
nunca aplique `members_edit_permissions` isoladamente (ou depois do revoke) em um banco ja endurecido,
pois reabriria a leitura de `members` para `anon`. Ao reordenar ou renumerar arquivos, preserve essa ordem.

## Historico

Em 18/12/2026 o historico foi alinhado: as versoes do banco passaram a ser os prefixos dos arquivos
(50 migrations), as de inspecao (`inspect_members_table`, `get_members_columns`, `check_members_indexes`)
sairam do historico, e 7 migrations aplicadas fora do repositorio ganharam arquivo (idempotentes).
