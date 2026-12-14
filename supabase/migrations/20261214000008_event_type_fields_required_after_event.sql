-- Obrigatoriedade "só a partir da data do evento", alternativa a is_required.
alter table public.event_type_fields add column if not exists required_after_event boolean not null default false;
alter table public.event_type_fields add constraint event_type_fields_one_required_mode check (not (is_required and required_after_event));
