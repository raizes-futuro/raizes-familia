-- Raízes Família: COMPLEMENTO do banco do painel (rodar DEPOIS das 6 migrações).
--
-- Não mexe nas regras que o banco já garante:
--   * a família continua existindo só como código (nome, telefone e nome dos filhos ficam no celular);
--   * foto e documento ficam no celular: o app manda só a impressão digital (evid_hash);
--   * saldo continua calculado a partir do extrato; o app não grava dinheiro;
--   * consentimento revogado ou vencido corta o acesso do app na hora;
--   * a contestação continua entrando pelo caminho anônimo que já existe.
--
-- O que acrescenta: uma coluna em coletas (id_local), o vínculo entre o login da família e o código dela,
-- duas funções para a família (ler o próprio resumo e registrar uma coleta pendente) e as tabelas app_
-- das funções que o painel não tem. Pode ser rodado de novo sem erro. Rode primeiro num branch de teste.

create extension if not exists pgcrypto;

-- ---------- 1. coletas: evitar duplicar reenvios da fila offline ----------
alter table public.coletas add column if not exists id_local text;
create unique index if not exists coletas_id_local_unico on public.coletas(id_local) where id_local is not null;

-- ---------- 2. Tabelas novas (familia_id é criado no passo 3, com o mesmo tipo de familias.id) ----------

-- Vínculo login -> família. Criado quando a família entra pela primeira vez com o código da agente.
create table if not exists app_acesso_familia (
  user_id uuid primary key references auth.users on delete cascade,
  cuida_das_criancas boolean not null default false,  -- quem recebe o bônus; o painel continua decidindo o valor
  ativo boolean not null default true,
  criado_por uuid references auth.users,
  criado_em timestamptz not null default now()
);

-- Códigos de uso único gerados pela agente. Só as funções do servidor leem (sem política para o app).
create table if not exists app_codigos_acesso (
  id uuid primary key default gen_random_uuid(),
  telefone text not null,
  codigo_hash text not null,
  finalidade text not null check (finalidade in ('entrar','trocar_pin')),
  gerado_por uuid references auth.users,
  expira_em timestamptz not null default now() + interval '30 minutes',
  usado_em timestamptz
);

-- Ouvidoria independente: coletor, validador e gestor NÃO leem. Pode ser anônima. Foto fica no celular.
create table if not exists app_ouvidoria (
  id uuid primary key default gen_random_uuid(),
  id_local text unique, protocolo text,
  tipo text, texto text not null check (length(texto) between 3 and 4000),
  anonimo boolean not null default false,
  autor uuid references auth.users on delete set null,
  evid_hash text,
  status text not null default 'recebida', resposta text,
  criada_em timestamptz not null default now()
);

-- Quem responde a ouvidoria. Fica fora de papeis de propósito: não é coletor, validador nem gestor.
create table if not exists app_ouvidores (user_id uuid primary key references auth.users on delete cascade);

create table if not exists app_pesquisa_respostas (
  id uuid primary key default gen_random_uuid(),
  id_local text unique, respostas jsonb not null,
  autor uuid references auth.users on delete cascade default auth.uid(),
  criada_em timestamptz not null default now()
);

create table if not exists app_agenda (
  id uuid primary key default gen_random_uuid(),
  data date not null, hora text, titulo text not null, local text,
  tipo text check (tipo in ('mutirao','feira','encontro','ponto')),
  publicado boolean not null default true
);

create table if not exists app_preferencias_aviso (
  user_id uuid primary key references auth.users on delete cascade,
  app boolean default true, whatsapp boolean default false, sms boolean default true,
  atualizado_em timestamptz not null default now()
);

create table if not exists app_avisos (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users on delete cascade, titulo text, texto text, tipo text,
  lido boolean not null default false, criado_em timestamptz not null default now()
);

-- Pedidos que a equipe resolve no painel: saque assistido, mudança de quem cuida das crianças,
-- família nova (a validadora cadastra no painel, consentimento primeiro), código de acesso, exclusão.
create table if not exists app_pedidos (
  id uuid primary key default gen_random_uuid(),
  id_local text unique,
  tipo text not null check (tipo in ('pedido','saque_confirmado','familia_nova','mudanca_responsavel','exclusao')),
  dados jsonb not null default '{}',
  status text not null default 'aberto' check (status in ('aberto','aprovado','recusado','feito')),
  autor uuid references auth.users on delete set null default auth.uid(),
  decidido_por uuid references auth.users, criado_em timestamptz not null default now(), decidido_em timestamptz
);

-- ---------- 3. familia_id com o tipo certo e apagado junto com a família (expurgo) ----------
do $$
declare
  tipo text := (select format_type(atttypid, atttypmod) from pg_attribute
                where attrelid = 'public.familias'::regclass and attname = 'id');
  t text;
begin
  foreach t in array array['app_acesso_familia','app_codigos_acesso','app_pedidos'] loop
    execute format('alter table public.%I add column if not exists familia_id %s references public.familias(id) on delete cascade', t, tipo);
  end loop;
end $$;
create index if not exists app_acesso_familia_idx on app_acesso_familia(familia_id);

-- ---------- 4. Funções ----------
create or replace function public.app_papel_equipe() returns text
language sql stable security definer set search_path = public as $$
  select papel from papeis where user_id = auth.uid() limit 1
$$;
create or replace function public.app_opera() returns boolean language sql stable as $$
  select coalesce(public.app_papel_equipe() in ('validador','gestor'), false)
$$;
create or replace function public.app_campo() returns boolean language sql stable as $$
  select coalesce(public.app_papel_equipe() in ('coletor','validador','gestor'), false)
$$;

-- Consentimento ativo: não revogado, não expurgado e dentro da validade (24 meses por padrão).
create or replace function public.app_consentimento_ativo(fid anyelement) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from consentimentos c
    where c.familia_id = fid and c.revogado_em is null and c.expurgado_em is null
      and c.coletado_em + make_interval(months => coalesce(c.validade_meses, 24)) > now()
  )
$$;

-- A família do login atual, só se o vínculo estiver ativo E o consentimento também.
create or replace function public.app_minha_familia() returns setof public.familias
language sql stable security definer set search_path = public as $$
  select f.* from familias f
  join app_acesso_familia a on a.familia_id = f.id
  where a.user_id = auth.uid() and a.ativo and public.app_consentimento_ativo(f.id)
  limit 1
$$;

-- Tudo o que a tela da família precisa, numa chamada. Nulo = sem acesso (o app mostra o aviso).
create or replace function public.app_familia_resumo() returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare f familias;
begin
  select * into f from app_minha_familia();
  if f.id is null then return null; end if;
  return jsonb_build_object(
    'codigo', f.codigo,
    'criancas', f.criancas,
    'saldo', (select coalesce(sum(valor), 0) from extrato where familia_id = f.id),  -- mesma soma da view saldo_familia
    'extrato', (select coalesce(jsonb_agg(to_jsonb(e) - 'familia_id'), '[]') from (select * from extrato where familia_id = f.id limit 200) e),
    'coletas', (select coalesce(jsonb_agg(jsonb_build_object('id', c.id, 'material', c.material, 'kg', c.kg, 'local', c.local,
                  'data', c.data, 'status', c.status, 'evid_hash', c.evid_hash) order by c.data desc), '[]')
                from (select * from coletas where familia_id = f.id order by data desc limit 60) c),
    'condicoes', (select coalesce(jsonb_agg(jsonb_build_object('mes', k.mes, 'tipo', k.tipo, 'status', k.status) order by k.mes desc), '[]')
                  from (select * from condicoes where familia_id = f.id order by mes desc limit 12) k),
    'bonus_reservado', (select coalesce(sum(valor), 0) from propostas where familia_id = f.id and status = 'reservada'),
    'bonus_executado', (select coalesce(sum(valor), 0) from propostas where familia_id = f.id and status = 'executada')
  );
end $$;

-- A família registra a própria entrega: entra como PENDENTE, com o código da família como coletor,
-- e só a impressão digital da foto. Quem valida continua sendo a equipe, no painel.
create or replace function public.app_registrar_coleta(
  p_id_local text, p_material text, p_kg numeric, p_local text, p_data timestamptz, p_evid_hash text
) returns void
language plpgsql volatile security definer set search_path = public as $$
declare f familias;
begin
  select * into f from app_minha_familia();
  if f.id is null then raise exception 'sem acesso ativo' using errcode = '42501'; end if;
  if p_kg is null or p_kg <= 0 or p_kg > 500 then raise exception 'peso inválido' using errcode = '22023'; end if;
  insert into coletas (id_local, coletor, material, kg, local, data, status, evid_hash, familia_id)
  values (p_id_local, f.codigo, p_material, p_kg, p_local, coalesce(p_data, now()), 'pendente', p_evid_hash, f.id)
  on conflict (id_local) where id_local is not null do nothing;
end $$;

revoke all on function public.app_familia_resumo() from public, anon;
revoke all on function public.app_registrar_coleta(text, text, numeric, text, timestamptz, text) from public, anon;
revoke all on function public.app_minha_familia() from public, anon;
grant execute on function public.app_familia_resumo() to authenticated;
grant execute on function public.app_registrar_coleta(text, text, numeric, text, timestamptz, text) to authenticated;

-- ---------- 5. Segurança por linha das tabelas novas ----------
alter table app_acesso_familia enable row level security;
alter table app_codigos_acesso enable row level security;
alter table app_ouvidoria enable row level security;
alter table app_pesquisa_respostas enable row level security;
alter table app_ouvidores enable row level security;  -- sem política: só o service role mexe
alter table app_agenda enable row level security;
alter table app_preferencias_aviso enable row level security;
alter table app_avisos enable row level security;
alter table app_pedidos enable row level security;

drop policy if exists app_acesso_le on app_acesso_familia;
create policy app_acesso_le on app_acesso_familia for select to authenticated using (user_id = auth.uid() or app_opera());
drop policy if exists app_acesso_gr on app_acesso_familia;
create policy app_acesso_gr on app_acesso_familia for all to authenticated using (app_opera()) with check (app_opera());

drop policy if exists app_ouv_cria on app_ouvidoria;
create policy app_ouv_cria on app_ouvidoria for insert to authenticated with check ((anonimo and autor is null) or autor = auth.uid());
drop policy if exists app_ouv_le on app_ouvidoria;
create policy app_ouv_le on app_ouvidoria for select to authenticated using (exists (select 1 from app_ouvidores o where o.user_id = auth.uid()) or (autor = auth.uid() and not anonimo));
drop policy if exists app_ouv_resp on app_ouvidoria;
create policy app_ouv_resp on app_ouvidoria for update to authenticated using (exists (select 1 from app_ouvidores o where o.user_id = auth.uid()));

drop policy if exists app_pesq_cria on app_pesquisa_respostas;
create policy app_pesq_cria on app_pesquisa_respostas for insert to authenticated with check (autor = auth.uid());
drop policy if exists app_pesq_le on app_pesquisa_respostas;
create policy app_pesq_le on app_pesquisa_respostas for select to authenticated using (app_opera());

drop policy if exists app_age_le on app_agenda;
create policy app_age_le on app_agenda for select to authenticated using (publicado or app_opera());
drop policy if exists app_age_gr on app_agenda;
create policy app_age_gr on app_agenda for all to authenticated using (app_opera()) with check (app_opera());

drop policy if exists app_pref_rw on app_preferencias_aviso;
create policy app_pref_rw on app_preferencias_aviso for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());

drop policy if exists app_avi_le on app_avisos;
create policy app_avi_le on app_avisos for select to authenticated using (user_id = auth.uid());
drop policy if exists app_avi_lido on app_avisos;
create policy app_avi_lido on app_avisos for update to authenticated using (user_id = auth.uid());

drop policy if exists app_ped_cria on app_pedidos;
create policy app_ped_cria on app_pedidos for insert to authenticated with check (
  autor = auth.uid() and (app_campo() or familia_id = (select id from app_minha_familia())));
drop policy if exists app_ped_le on app_pedidos;
create policy app_ped_le on app_pedidos for select to authenticated using (autor = auth.uid() or app_opera());
drop policy if exists app_ped_dec on app_pedidos;
create policy app_ped_dec on app_pedidos for update to authenticated using (app_opera());
-- app_codigos_acesso: nenhuma política de propósito. Só as funções do servidor (service role) acessam.

-- ---------- 6. Conferência depois de rodar ----------
-- select app_familia_resumo();   -- logado como uma família de teste: deve voltar o resumo
-- Revogue o consentimento dessa família e rode de novo: deve voltar null.
