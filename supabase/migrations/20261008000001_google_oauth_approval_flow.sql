-- Reconstruida do historico do banco (versao original 20261008124800), idempotente.
-- Rollback: nao ha rollback simples; reverter manualmente handle_new_user/custom_access_token_hook se necessario.

ALTER TABLE public.profiles ALTER COLUMN church_id DROP NOT NULL;

DROP TRIGGER IF EXISTS trg_on_auth_user_created ON auth.users;

CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER SET search_path = public
AS $$
BEGIN
  INSERT INTO public.profiles (id, email, name, role, church_id, is_active)
  VALUES (
    NEW.id,
    NEW.email,
    COALESCE(NEW.raw_user_meta_data->>'full_name', NEW.email),
    'viewer',
    NULL,
    false
  )
  ON CONFLICT (id) DO NOTHING;
  RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION public.custom_access_token_hook(event jsonb)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER SET search_path = public
AS $$
DECLARE
  claims      jsonb;
  user_role   text;
  user_active boolean;
  user_church uuid;
BEGIN
  SELECT role, is_active, church_id
    INTO user_role, user_active, user_church
    FROM public.profiles
   WHERE id = (event->>'user_id')::uuid;

  claims := event->'claims';
  claims := jsonb_set(claims, '{user_role}',  to_jsonb(COALESCE(user_role,   'viewer')));
  claims := jsonb_set(claims, '{is_active}',  to_jsonb(COALESCE(user_active, false)));
  claims := jsonb_set(claims, '{church_id}',  to_jsonb(user_church));

  RETURN jsonb_set(event, '{claims}', claims);
END;
$$;

GRANT EXECUTE ON FUNCTION public.custom_access_token_hook TO supabase_auth_admin;
REVOKE EXECUTE ON FUNCTION public.custom_access_token_hook FROM PUBLIC;
