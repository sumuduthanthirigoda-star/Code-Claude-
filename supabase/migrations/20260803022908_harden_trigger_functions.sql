-- Pin search_path on SECURITY DEFINER trigger functions (mutable
-- search_path is a privilege-escalation vector) and revoke direct RPC
-- execution by anon/authenticated — these are trigger-only functions, never
-- meant to be called outside an insert on auth.users/workspaces.
alter function public.handle_new_user() set search_path = public, pg_temp;
alter function public.handle_new_workspace() set search_path = public, pg_temp;

revoke execute on function public.handle_new_user() from anon, authenticated, public;
revoke execute on function public.handle_new_workspace() from anon, authenticated, public;
