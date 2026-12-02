-- ============================================================
-- MINHAS CONTAS — configuração completa do banco de dados
-- Cole este arquivo INTEIRO no "SQL Editor" do Supabase e clique em Run.
-- (Use um projeto Supabase NOVO, separado do sistema do escritório.)
-- ============================================================

-- 1. Perfis (nível de permissão de cada usuário)
create table if not exists public.profiles (
  id uuid references auth.users(id) on delete cascade primary key,
  email text,
  nome text,
  role text not null default 'visualizante',
  created_at timestamp with time zone default now()
);

alter table public.profiles enable row level security;

-- Função auxiliar: descobre o nível (role) do usuário logado
create or replace function public.get_my_role()
returns text as $$
  select role from public.profiles where id = auth.uid();
$$ language sql stable security definer;

drop policy if exists "usuarios veem todos os perfis" on public.profiles;
create policy "usuarios veem todos os perfis"
  on public.profiles for select
  using (auth.role() = 'authenticated');

drop policy if exists "admin edita perfis" on public.profiles;
create policy "admin edita perfis"
  on public.profiles for update
  using (public.get_my_role() = 'admin');

-- Toda vez que um usuário novo é criado, uma linha é criada em "profiles"
create or replace function public.handle_new_user()
returns trigger as $$
begin
  insert into public.profiles (id, email, role)
  values (new.id, new.email, 'visualizante');
  return new;
end;
$$ language plpgsql security definer;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute procedure public.handle_new_user();

-- 2. Boas-vindas (aparece uma vez por semana, por usuário)
create table if not exists public.visitas_usuario (
  user_id uuid primary key references auth.users(id) on delete cascade,
  ultima_boas_vindas timestamp with time zone
);

alter table public.visitas_usuario enable row level security;

drop policy if exists "usuario ve a propria visita" on public.visitas_usuario;
create policy "usuario ve a propria visita" on public.visitas_usuario for select using (auth.uid() = user_id);

drop policy if exists "usuario grava a propria visita" on public.visitas_usuario;
create policy "usuario grava a propria visita" on public.visitas_usuario for insert with check (auth.uid() = user_id);

drop policy if exists "usuario atualiza a propria visita" on public.visitas_usuario;
create policy "usuario atualiza a propria visita" on public.visitas_usuario for update using (auth.uid() = user_id);

-- 3. Anos disponíveis em Contas a Pagar (o botão "+ Criar ano" cria os próximos)
create table if not exists public.contas_pagar_anos (
  ano integer primary key
);

insert into public.contas_pagar_anos (ano) values (2025), (2026), (2027), (2028)
on conflict (ano) do nothing;

alter table public.contas_pagar_anos enable row level security;

drop policy if exists "ver anos" on public.contas_pagar_anos;
create policy "ver anos" on public.contas_pagar_anos for select using (auth.role() = 'authenticated');

drop policy if exists "criar anos" on public.contas_pagar_anos;
create policy "criar anos" on public.contas_pagar_anos for insert with check (public.get_my_role() in ('admin', 'operador'));

-- 4. Contas a Pagar
create table if not exists public.contas_pagar (
  id uuid primary key default gen_random_uuid(),
  ano integer not null,
  mes integer not null,
  pagamento text,
  referencia text,
  referencia_tipo text,
  recebedor text,
  pagador text,
  dia_vencimento integer,
  status text,
  data_pagamento text,
  valor_pago numeric(12,2),
  valor_previsto numeric(12,2),
  observacoes text,
  created_by uuid references auth.users(id),
  created_at timestamp with time zone default now(),
  atualizado_em timestamp with time zone not null default now()
);

alter table public.contas_pagar enable row level security;

drop policy if exists "ver contas_pagar" on public.contas_pagar;
create policy "ver contas_pagar" on public.contas_pagar for select using (auth.role() = 'authenticated');

drop policy if exists "criar contas_pagar" on public.contas_pagar;
create policy "criar contas_pagar" on public.contas_pagar for insert with check (public.get_my_role() in ('admin', 'operador'));

drop policy if exists "editar contas_pagar" on public.contas_pagar;
create policy "editar contas_pagar" on public.contas_pagar for update using (public.get_my_role() in ('admin', 'operador'));

drop policy if exists "apagar contas_pagar" on public.contas_pagar;
create policy "apagar contas_pagar" on public.contas_pagar for delete using (public.get_my_role() = 'admin');

-- 5. Pagamentos (gerados automaticamente a partir de Contas a Pagar com status "pago")
create table if not exists public.pagamentos (
  id uuid primary key default gen_random_uuid(),
  conta_pagar_id uuid unique references public.contas_pagar(id) on delete cascade,
  ano integer not null,
  mes integer not null,
  pagamento text,
  referencia text,
  recebedor text,
  pagador text,
  valor numeric(12,2),
  data_pagamento text,
  created_at timestamp with time zone default now(),
  atualizado_em timestamp with time zone not null default now()
);

alter table public.pagamentos enable row level security;

drop policy if exists "ver pagamentos" on public.pagamentos;
create policy "ver pagamentos" on public.pagamentos for select using (auth.role() = 'authenticated');

drop policy if exists "criar pagamentos" on public.pagamentos;
create policy "criar pagamentos" on public.pagamentos for insert with check (public.get_my_role() in ('admin', 'operador'));

drop policy if exists "editar pagamentos" on public.pagamentos;
create policy "editar pagamentos" on public.pagamentos for update using (public.get_my_role() in ('admin', 'operador'));

drop policy if exists "apagar pagamentos" on public.pagamentos;
create policy "apagar pagamentos" on public.pagamentos for delete using (public.get_my_role() in ('admin', 'operador'));

-- 6. Backups em PDF (um por mês de Contas a Pagar)
insert into storage.buckets (id, name, public)
values ('backups-contas', 'backups-contas', false)
on conflict (id) do nothing;

drop policy if exists "enviar backups de contas" on storage.objects;
create policy "enviar backups de contas"
  on storage.objects for insert
  with check (bucket_id = 'backups-contas' and public.get_my_role() in ('admin', 'operador'));

drop policy if exists "atualizar backups de contas" on storage.objects;
create policy "atualizar backups de contas"
  on storage.objects for update
  using (bucket_id = 'backups-contas' and public.get_my_role() in ('admin', 'operador'));

drop policy if exists "ver backups de contas" on storage.objects;
create policy "ver backups de contas"
  on storage.objects for select
  using (bucket_id = 'backups-contas' and public.get_my_role() = 'admin');

drop policy if exists "apagar backups de contas" on storage.objects;
create policy "apagar backups de contas"
  on storage.objects for delete
  using (bucket_id = 'backups-contas' and public.get_my_role() = 'admin');
