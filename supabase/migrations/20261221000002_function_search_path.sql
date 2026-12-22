-- Pin search_path on helper functions (Supabase security advisor).
alter function public.bake_day_defaults() set search_path = public;
alter function public.list_bake_days(date, date) set search_path = public;
alter function public.bake_day_used_units(uuid) set search_path = public;
