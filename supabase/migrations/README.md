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

   Se o `update` falhar com `duplicate key` (`schema_migrations_pkey`), ja existe uma linha com o prefixo certo
   (acontece quando a migration foi registrada antes). Nao force: confira as duas linhas e **apague a duplicata**
   com o carimbo de data e hora, mantendo a de prefixo certo. Foi o caso das migrations `20261221000001` e `20261221000002`:

   ```sql
   delete from supabase_migrations.schema_migrations
   where version = '20261221174306' and name = 'stock_movements_integridade';
   ```
5. **Regenere os tipos do banco.** O cliente do navegador usa `lib/supabase/database.types.ts` (tipo `Database`).
   Toda migration que cria/altera tabela, coluna, tipo ou funcao precisa regenerar esse arquivo **no mesmo commit**:
   `npx supabase gen types typescript --project-id lggbgqqnguoacuilbugm --schema public > lib/supabase/database.types.ts`
   (ou `generate_typescript_types` do conector Supabase, gravando o resultado no mesmo arquivo). Depois rode `npx tsc --noEmit`.
   Sem isso o tipo fica desatualizado e o `tsc` aponta coluna inexistente ou faltando. O arquivo so descreve estrutura (sem dados).
   O CI (`scripts/check-types-migrations.sh`) falha quando uma migration muda e `database.types.ts` nao. Se a migration nao altera
   o schema exposto (so dados, policy ou gatilho sem coluna nova), declare no cabecalho do arquivo: `-- types: sem-mudanca`.

6. Rode `npm test` e `npm run build`, faca o commit e confira o CI (`testes-e-build` e `Supabase Preview`).

## Ordem importa: members_edit_permissions x revoke_anon_gestoque

`20261118000004_members_edit_permissions.sql` concede `select` em `public.members` a `anon`.
`20261216000007_revoke_anon_gestoque.sql` revoga isso. Os arquivos so sao seguros **nesta ordem**:
nunca aplique `members_edit_permissions` isoladamente (ou depois do revoke) em um banco ja endurecido,
pois reabriria a leitura de `members` para `anon`. Ao reordenar ou renumerar arquivos, preserve essa ordem.

## Historico

Em 18/12/2026 o historico foi alinhado: as versoes do banco passaram a ser os prefixos dos arquivos
(50 migrations), as de inspecao (`inspect_members_table`, `get_members_columns`, `check_members_indexes`)
sairam do historico, e 7 migrations aplicadas fora do repositorio ganharam arquivo (idempotentes).

## Estoque: gatilhos de `stock_movements` e view de saldo

Desde 21/12/2026 as funcoes e os gatilhos de `public.stock_movements` estao versionados
(`20261221000001_stock_movements_integridade` e `20261221000002_stock_movements_gatilhos`): integridade entre igrejas,
checagem de saldo, auditoria, ultimo valor de compra e **um unico dono do saldo** (`fn_update_product_quantity`).
A view `public.product_location_balance` e `security_invoker` (`20261221000003_view_saldo_security_invoker`): respeita o RLS
de quem consulta. Mudancas nesses gatilhos ou na view entram por migration, com teste em `supabase/tests/` (rollback).

## Lista de bloqueio de membros anonimizados (`members_bloqueados`)

A migration `20261217000027_members_anonimizar` cria `public.members_bloqueados` (`church_id` + sha256 do e-mail
normalizado). Quando um membro e anonimizado (`anonymize_member`), o e-mail dele entra nessa lista e o sync e o
cadastro manual passam a recusa-lo (o sync ignora a linha e registra so a contagem; a trigger `members_bloqueio_email`
barra qualquer INSERT/UPDATE de e-mail bloqueado).

**Desbloquear exige SQL manual, de proposito.** A tabela nao tem policy de INSERT, UPDATE nem DELETE para ninguem de
sessao (nem admin); so a funcao `anonymize_member` grava. Para liberar um e-mail (por exemplo, se o titular pedir para
voltar), rode como dono, no SQL Editor, depois de conferir com quem pediu:

```sql
delete from public.members_bloqueados
where church_id = '<id da igreja>'
  and email_hash = encode(extensions.digest(lower(btrim('<e-mail>')), 'sha256'), 'hex');
```

Isso so libera o e-mail; os dados anonimizados NAO voltam (a anonimizacao nao e reversivel). Nao coloque e-mails reais
em arquivos versionados: o repositorio e publico.
