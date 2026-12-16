-- Teste da migration 12: todo bucket tem limite de tamanho e lista de tipos; nenhum permite SVG/HTML/script;
-- e os objetos que ja existem continuam dentro das regras (nao ficam "fora de conformidade").
-- Desfeito no fim (raise exception). Para testar ANTES de aplicar, cole a migration 12 antes do bloco.
-- Esperado: sem_limite=[] sem_tipos=[] tipo_perigoso=[] objetos_fora=0
do $t$
declare out text := ''; a text; b text; c text; n int;
begin
  select coalesce(string_agg(id, ','), '') into a from storage.buckets where file_size_limit is null or file_size_limit > 10485760;
  select coalesce(string_agg(id, ','), '') into b from storage.buckets where allowed_mime_types is null or cardinality(allowed_mime_types) = 0;
  select coalesce(string_agg(distinct x.id, ','), '') into c from (select id, unnest(allowed_mime_types) m from storage.buckets) x
    where x.m ~* '(svg|html|javascript|octet-stream|\*)';
  select count(*) into n from storage.objects o join storage.buckets bk on bk.id = o.bucket_id
    where (bk.file_size_limit is not null and (o.metadata->>'size')::bigint > bk.file_size_limit)
       or (bk.allowed_mime_types is not null and not ((o.metadata->>'mimetype') = any(bk.allowed_mime_types)));
  out := 'sem_limite=[' || a || '] sem_tipos=[' || b || '] tipo_perigoso=[' || c || '] objetos_fora=' || n;
  raise exception 'RESULTADO %', out;
end $t$;
