-- ============================================================
-- ATUALIZAÇÃO 02 — Lembretes livres na Home (um por usuário)
-- Cole este arquivo INTEIRO no SQL Editor do Supabase e clique em Run.
-- Pode rodar mais de uma vez sem problema.
-- ============================================================

create table if not exists public.notas_home (
  user_id uuid primary key references auth.users(id) on delete cascade,
  texto text not null,
  atualizado_em timestamp with time zone not null default now()
);

alter table public.notas_home enable row level security;

-- Todos os usuários logados leem os lembretes de todos
drop policy if exists "ver notas da home" on public.notas_home;
create policy "ver notas da home" on public.notas_home
  for select using (public.get_my_role() in ('admin', 'operador'));

-- Cada usuário cria, edita e apaga SOMENTE o próprio lembrete
drop policy if exists "criar propria nota" on public.notas_home;
create policy "criar propria nota" on public.notas_home
  for insert with check (auth.uid() = user_id);

drop policy if exists "editar propria nota" on public.notas_home;
create policy "editar propria nota" on public.notas_home
  for update using (auth.uid() = user_id) with check (auth.uid() = user_id);

drop policy if exists "apagar propria nota" on public.notas_home;
create policy "apagar propria nota" on public.notas_home
  for delete using (auth.uid() = user_id);

grant select, insert, update, delete on public.notas_home to authenticated, service_role;
