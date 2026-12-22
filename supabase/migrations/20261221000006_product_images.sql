-- Public bucket for cake photos uploaded from the admin panel.
-- Uploads go through the server with the service role, so no storage
-- policies are needed. Skipped where Supabase Storage isn't installed (CI).
do $$
begin
  if exists (select 1 from information_schema.tables where table_schema = 'storage' and table_name = 'buckets') then
    insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
    values ('product-images', 'product-images', true, 4194304, array['image/jpeg', 'image/png', 'image/webp'])
    on conflict (id) do nothing;
  end if;
end $$;
