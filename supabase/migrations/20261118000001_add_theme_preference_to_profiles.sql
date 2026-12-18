-- Reconstruida do historico (versao original 20261118161052). Idempotente.
-- Rollback: alter table public.profiles drop column if exists theme_preference;
ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS theme_preference text
    DEFAULT 'light'
    CHECK (theme_preference IN ('light', 'dark'));
