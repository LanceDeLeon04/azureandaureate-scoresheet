-- Quick fix: "UPDATE requires a WHERE clause". Paste into the Supabase SQL Editor and run.
create or replace function public.scs_pageant_admin_clear_scores(p_token text)
returns void language plpgsql security definer set search_path = public, extensions as $$
begin
  perform scs_pageant_require_admin(p_token);
  delete from scs_pageant_scores      where id is not null;
  delete from scs_pageant_submissions where judge_id is not null;
  update scs_pageant_candidates set is_finalist = false where id is not null;
end $$;

create or replace function public.scs_pageant_admin_set_finalists(p_token text, p_ids uuid[])
returns void language plpgsql security definer set search_path = public, extensions as $$
begin
  perform scs_pageant_require_admin(p_token);
  update scs_pageant_candidates set is_finalist = (id = any(p_ids)) where id is not null;
end $$;
