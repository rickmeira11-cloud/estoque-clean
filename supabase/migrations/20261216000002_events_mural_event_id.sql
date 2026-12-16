-- Vínculo entre o evento do app e o evento do calendário (mural_events.id, uuid em outro projeto Supabase).
-- Permite que a sincronização atualize ou remova o evento do app quando ele muda ou some do calendário.
-- Eventos criados no app (manuais ou recorrentes) ficam com NULL e nunca são tocados pela sincronização.
alter table public.events add column if not exists mural_event_id text;
create unique index if not exists events_church_mural_event_uidx
  on public.events (church_id, mural_event_id) where mural_event_id is not null;
