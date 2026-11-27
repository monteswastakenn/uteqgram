-- Tabla de posts para UTEQGram. Ejecutar en Supabase > SQL Editor.
create table if not exists public.posts (
  id text primary key,
  title text not null check (length(trim(title)) > 0),
  location text not null check (length(trim(location)) > 0),
  image text,
  created_at timestamptz not null default now()
);

alter table public.posts enable row level security;

-- Cualquiera puede ver y publicar posts (la app no tiene login).
drop policy if exists "posts_select_public" on public.posts;
create policy "posts_select_public" on public.posts
  for select to anon, authenticated using (true);

drop policy if exists "posts_insert_public" on public.posts;
create policy "posts_insert_public" on public.posts
  for insert to anon, authenticated with check (true);

grant select, insert on public.posts to anon, authenticated;

-- Post de ejemplo
insert into public.posts (id, title, location, image)
values ('ejemplo-1', 'Bienvenido a UTEQGram', 'Querétaro', '/src/images/sf-boat.jpg')
on conflict (id) do nothing;
