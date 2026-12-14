-- O mesmo membro não pode estar ativo duas vezes no mesmo ministério.
-- Parcial: quem foi removido (is_active = false) pode ser adicionado de novo.
create unique index if not exists ministry_members_active_unique
  on public.ministry_members (ministry_id, member_id)
  where is_active;
