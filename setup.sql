-- DocuMind: jalankan sekali di Supabase -> SQL Editor -> New query -> Run

-- 1) Tabel data (dokumen, teks per halaman, kategori, koleksi, riwayat)
create table if not exists public.dm_kv (
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  path text not null,
  data jsonb not null,
  updated_at timestamptz not null default now(),
  primary key (user_id, path)
);
alter table public.dm_kv enable row level security;

-- izin dasar untuk pengguna yang sudah login (wajib di project Supabase baru)
grant usage on schema public to authenticated;
grant select, insert, update, delete on table public.dm_kv to authenticated;

drop policy if exists "dm_kv own rows" on public.dm_kv;
create policy "dm_kv own rows" on public.dm_kv
  for all to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

-- 2) Penyimpanan file asli (bucket private, satu folder per akun)
insert into storage.buckets (id, name, public, file_size_limit)
values ('documind', 'documind', false, 52428800)
on conflict (id) do nothing;

drop policy if exists "documind read own" on storage.objects;
drop policy if exists "documind insert own" on storage.objects;
drop policy if exists "documind update own" on storage.objects;
drop policy if exists "documind delete own" on storage.objects;
create policy "documind read own" on storage.objects for select to authenticated
  using (bucket_id = 'documind' and (storage.foldername(name))[1] = auth.uid()::text);
create policy "documind insert own" on storage.objects for insert to authenticated
  with check (bucket_id = 'documind' and (storage.foldername(name))[1] = auth.uid()::text);
create policy "documind update own" on storage.objects for update to authenticated
  using (bucket_id = 'documind' and (storage.foldername(name))[1] = auth.uid()::text);
create policy "documind delete own" on storage.objects for delete to authenticated
  using (bucket_id = 'documind' and (storage.foldername(name))[1] = auth.uid()::text);
