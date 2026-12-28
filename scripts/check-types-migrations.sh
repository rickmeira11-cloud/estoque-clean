#!/usr/bin/env bash
# Falha se uma migration mudou no intervalo e lib/supabase/database.types.ts nao.
# Uso: scripts/check-types-migrations.sh <base> <head>
# Escape: uma migration que nao altera o schema exposto (so dados, policy, gatilho sem coluna nova)
# declara na primeira linha de cabecalho:  -- types: sem-mudanca
set -euo pipefail

base="${1:-}"; head="${2:-HEAD}"
if [ -z "$base" ] || [ "$base" = "0000000000000000000000000000000000000000" ]; then
  echo "Sem commit base; nada a comparar."; exit 0
fi

changed=$(git diff --name-only --diff-filter=AM "$base" "$head" -- 'supabase/migrations/*.sql')
[ -z "$changed" ] && { echo "Nenhuma migration alterada."; exit 0; }

if git diff --name-only "$base" "$head" -- lib/supabase/database.types.ts | grep -q .; then
  echo "Migrations alteradas e database.types.ts tambem. OK."; exit 0
fi

pendentes=""
while IFS= read -r f; do
  if ! grep -qiE '^--[[:space:]]*types:[[:space:]]*sem-mudanca' "$f"; then pendentes="$pendentes$f"$'\n'; fi
done <<< "$changed"

if [ -z "$pendentes" ]; then
  echo "Todas as migrations alteradas declaram 'types: sem-mudanca'. OK."; exit 0
fi

echo "::error::Migrations alteradas sem regenerar lib/supabase/database.types.ts:"
printf '%s' "$pendentes"
echo "Regenere os tipos (generate_typescript_types) e commite, ou, se o schema exposto nao mudou, adicione '-- types: sem-mudanca' no cabecalho da migration."
exit 1
