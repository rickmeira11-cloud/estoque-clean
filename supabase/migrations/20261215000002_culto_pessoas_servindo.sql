-- Campo "Pessoas servindo" no tipo de evento Culto.
-- A partir de 2026-12-15, "Adultos presentes" é só a congregação; quem serve entra aqui.
-- Mesmo padrão dos outros campos do Culto: opcional antes da data, obrigatório a partir dela.
-- Eventos já registrados não são tocados (ficam sem valor neste campo).
insert into public.event_type_fields (event_type_id, field_key, label, field_type, is_required, required_after_event, sort_order, is_active)
select t.id, 'pessoas_servindo', 'Pessoas servindo', 'number', false, true,
       coalesce((select max(f.sort_order) + 1 from public.event_type_fields f where f.event_type_id = t.id), 0), true
from public.event_types t
where lower(t.name) like 'culto%'
  and not exists (select 1 from public.event_type_fields f where f.event_type_id = t.id and f.field_key = 'pessoas_servindo');
