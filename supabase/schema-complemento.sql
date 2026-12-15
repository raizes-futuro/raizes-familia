-- Raízes Família: COMPLEMENTO do banco do painel. Rodar DEPOIS das migrações 01 a 07 e 09 do painel
-- (repositório Raizes-do-Futuro, pasta supabase/migracoes). Pode ser rodado de novo sem erro.
-- Rode primeiro num projeto de TESTE. O teste automático está em testes/banco.test.mjs.
--
-- Regras do painel que continuam valendo:
--   * a família existe só como código. Nome e telefone NÃO ficam no banco: do telefone só guardamos
--     um código embaralhado (contato_hash), feito na função do servidor com um segredo que não está aqui;
--   * foto fica no celular: vai só a impressão digital (evid_hash);
--   * saldo é a soma do extrato; o app não grava dinheiro;
--   * consentimento revogado ou vencido corta o acesso na hora (função consentida() do painel).

begin;

-- ---------- 1. coletas: não duplicar reenvios da fila offline ----------
alter table public.coletas add column if not exists id_local text;
create unique index if not exists coletas_id_local_unico on public.coletas(id_local) where id_local is not null;

-- ---------- 2. Tabelas novas ----------
-- Vínculo entre o login e a família. Só as funções do servidor gravam.
create table if not exists public.app_acesso_familia (
  user_id      uuid primary key references auth.users on delete cascade,
  familia_id   bigint not null references public.familias(id) on delete cascade,
  contato_hash text not null unique check (contato_hash ~ '^[0-9a-f]{64}$'),
  ativo        boolean not null default true,
  criado_por   uuid references auth.users on delete set null,
  criado_em    timestamptz not null default now()
);
create index if not exists app_acesso_familia_idx on public.app_acesso_familia(familia_id);

-- Códigos de uso único. Nenhuma política: nem a equipe lê.
create table if not exists public.app_codigos_acesso (
  id           uuid primary key default gen_random_uuid(),
  familia_id   bigint not null references public.familias(id) on delete cascade,
  contato_hash text not null check (contato_hash ~ '^[0-9a-f]{64}$'),
  codigo_hash  text not null check (codigo_hash ~ '^[0-9a-f]{64}$'),
  finalidade   text not null check (finalidade in ('entrar','trocar_pin')),
  tentativas   int not null default 0,
  gerado_por   uuid references auth.users on delete set null,
  criado_em    timestamptz not null default now(),
  expira_em    timestamptz not null default now() + interval '30 minutes',
  usado_em     timestamptz
);
create index if not exists app_codigos_busca on public.app_codigos_acesso(contato_hash, finalidade);

-- Ouvidoria: coletor, validador e gestor NÃO leem. Só quem está em app_ouvidores.
create table if not exists public.app_ouvidoria (
  id uuid primary key default gen_random_uuid(),
  id_local text unique, protocolo text,
  tipo text, texto text not null check (length(texto) between 3 and 4000),
  anonimo boolean not null default false,
  autor uuid references auth.users on delete set null,
  evid_hash text,
  status text not null default 'recebida', resposta text,
  criada_em timestamptz not null default now()
);
create table if not exists public.app_ouvidores (user_id uuid primary key references auth.users on delete cascade);

create table if not exists public.app_pesquisa_respostas (
  id uuid primary key default gen_random_uuid(),
  id_local text unique, respostas jsonb not null,
  autor uuid references auth.users on delete cascade default auth.uid(),
  criada_em timestamptz not null default now()
);

create table if not exists public.app_agenda (
  id uuid primary key default gen_random_uuid(),
  data date not null, hora text, titulo text not null, local text,
  tipo text check (tipo in ('mutirao','feira','encontro')),
  publicado boolean not null default true
);

create table if not exists public.app_avisos (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users on delete cascade, titulo text not null, texto text, tipo text,
  criado_em timestamptz not null default now()
);

-- Pedidos que a equipe resolve. "dados" nunca leva nome nem telefone (o app filtra por lista do que pode subir).
create table if not exists public.app_pedidos (
  id uuid primary key default gen_random_uuid(),
  id_local text unique,
  familia_id bigint references public.familias(id) on delete cascade,
  tipo text not null check (tipo in ('pedido','saque_confirmado','familia_nova','mudanca_responsavel','exclusao')),
  dados jsonb not null default '{}',
  protocolo text,
  status text not null default 'aberto' check (status in ('aberto','aprovado','recusado','feito')),
  autor uuid references auth.users on delete set null default auth.uid(),
  decidido_por uuid references auth.users on delete set null,
  criado_em timestamptz not null default now(), decidido_em timestamptz
);

-- ---------- 3. Funções ----------
create or replace function public.app_opera() returns boolean
language sql stable set search_path = public as $$ select coalesce(meu_papel() in ('validador','gestor'), false) $$;
create or replace function public.app_campo() returns boolean
language sql stable set search_path = public as $$ select coalesce(meu_papel() in ('coletor','validador','gestor'), false) $$;

-- Mesmo formato de id que o painel usa: milissegundos + sufixo aleatório.
create or replace function public.app_novo_id() returns bigint
language sql volatile set search_path = public as $$
  select (extract(epoch from clock_timestamp()) * 1000)::bigint * 1000 + floor(random() * 1000)::bigint
$$;

-- A família do login atual, só com vínculo ativo E consentimento vigente.
create or replace function public.app_minha_familia() returns bigint
language sql stable security definer set search_path = public as $$
  select a.familia_id from app_acesso_familia a
   where a.user_id = auth.uid() and a.ativo and consentida(a.familia_id)
$$;

-- Tudo o que o app da família mostra. Nulo = sem acesso.
create or replace function public.app_familia_resumo() returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare fid bigint := app_minha_familia(); f familias;
begin
  if fid is null then return null; end if;
  select * into f from familias where id = fid;
  if f.id is null then return null; end if;
  return jsonb_build_object(
    'familia_id', f.id, 'codigo', f.codigo, 'criancas', f.criancas,
    'saldo', (select coalesce(sum(valor), 0) from extrato where familia_id = fid),
    'extrato', (select coalesce(jsonb_agg(jsonb_build_object('id', e.id, 'descricao', e.descricao, 'valor', e.valor, 'criado_em', e.criado_em)
                  order by e.criado_em desc, e.id desc), '[]')
                from (select * from extrato where familia_id = fid order by criado_em desc, id desc limit 200) e),
    'coletas', (select coalesce(jsonb_agg(jsonb_build_object('id', c.id, 'id_local', c.id_local, 'material', c.material, 'kg', c.kg,
                  'local', c.local, 'data', c.data, 'status', c.status, 'evid_hash', c.evid_hash) order by c.data desc, c.id desc), '[]')
                from (select * from coletas where familia_id = fid order by data desc, id desc limit 100) c),
    -- condicoes.mes é texto ("Julho"): a ordem certa é a do id, que cresce com o tempo
    'condicoes', (select coalesce(jsonb_agg(jsonb_build_object('id', k.id, 'mes', k.mes, 'tipo', k.tipo, 'status', k.status) order by k.id desc), '[]')
                  from (select * from condicoes where familia_id = fid order by id desc limit 24) k),
    'bonus_guardado', (select coalesce(sum(valor), 0) from propostas where familia_id = fid and status in ('reservada','aguardando')),
    'avisos', (select coalesce(jsonb_agg(jsonb_build_object('id', v.id, 'titulo', v.titulo, 'texto', v.texto, 'tipo', v.tipo, 'criado_em', v.criado_em)
                 order by v.criado_em desc), '[]')
               from (select * from app_avisos where user_id = auth.uid() order by criado_em desc limit 30) v),
    'agenda', (select coalesce(jsonb_agg(jsonb_build_object('id', g.id, 'data', g.data, 'hora', g.hora, 'titulo', g.titulo, 'local', g.local, 'tipo', g.tipo)
                 order by g.data, g.hora), '[]')
               from (select * from app_agenda where publicado and data >= current_date order by data, hora limit 20) g)
  );
end $$;

-- Registra uma entrega, sempre PENDENTE. A família registra a própria; a equipe informa de qual família é.
create or replace function public.app_registrar_coleta(
  p_id_local text, p_material text, p_kg numeric, p_local text, p_data timestamptz, p_evid_hash text,
  p_familia bigint default null
) returns void
language plpgsql volatile security definer set search_path = public as $$
declare fid bigint; cod text;
begin
  if app_campo() then
    fid := p_familia;
    if fid is null or not consentida(fid) then raise exception 'família sem autorização ativa' using errcode = '42501'; end if;
  else
    fid := app_minha_familia();  -- p_familia é ignorado: a família só registra para ela mesma
    if fid is null then raise exception 'sem acesso ativo' using errcode = '42501'; end if;
  end if;
  select codigo into cod from familias where id = fid;
  if cod is null then raise exception 'família não encontrada' using errcode = '42501'; end if;
  if char_length(coalesce(p_id_local, '')) not between 8 and 80 then raise exception 'identificador inválido' using errcode = '22023'; end if;
  if p_kg is null or p_kg <= 0 or p_kg > 500 then raise exception 'peso inválido' using errcode = '22023'; end if;
  if char_length(coalesce(p_material, '')) not between 2 and 60 or char_length(coalesce(p_local, '')) not between 2 and 120 then
    raise exception 'material ou local inválido' using errcode = '22023'; end if;
  if p_evid_hash is not null and p_evid_hash !~ '^[0-9a-f]{64}$' then raise exception 'prova inválida' using errcode = '22023'; end if;
  insert into coletas (id, id_local, coletor, material, kg, local, data, status, evid_hash, familia_id)
  values (app_novo_id(), p_id_local, cod, p_material, p_kg, p_local,
          (least(coalesce(p_data, now()), now()) at time zone 'America/Bahia')::date, 'pendente', p_evid_hash, fid)
  on conflict (id_local) where id_local is not null do nothing;
end $$;

-- Lista de famílias para o modo agente. Só código, nunca nome.
create or replace function public.app_equipe_familias() returns table (
  id bigint, codigo text, criancas int, saldo numeric, tem_app boolean)
language plpgsql stable security definer set search_path = public as $$
begin
  if not app_campo() then raise exception 'só a equipe' using errcode = '42501'; end if;
  return query
    select f.id, f.codigo, f.criancas,
           coalesce((select sum(e.valor) from extrato e where e.familia_id = f.id), 0),
           exists (select 1 from app_acesso_familia a where a.familia_id = f.id and a.ativo)
      from familias f where consentida(f.id) order by f.codigo;
end $$;

-- A equipe encerra um pedido.
create or replace function public.app_concluir_pedido(p_id uuid) returns void
language plpgsql volatile security definer set search_path = public as $$
begin
  if not app_opera() then raise exception 'só validadora ou gestora' using errcode = '42501'; end if;
  update app_pedidos set status = 'feito', decidido_por = auth.uid(), decidido_em = now() where id = p_id and status = 'aberto';
end $$;

-- ---------- 4. Funções usadas SÓ pelo servidor (service_role) ----------
-- Guarda um código novo e cancela os anteriores do mesmo contato.
create or replace function public.app_gravar_codigo(
  p_familia bigint, p_contato_hash text, p_codigo_hash text, p_finalidade text, p_por uuid) returns void
language plpgsql volatile security definer set search_path = public as $$
begin
  if not consentida(p_familia) or not exists (select 1 from familias where id = p_familia) then
    raise exception 'família sem autorização ativa' using errcode = '22023'; end if;
  if p_finalidade = 'trocar_pin' and not exists (
    select 1 from app_acesso_familia where contato_hash = p_contato_hash and familia_id = p_familia and ativo) then
    raise exception 'este telefone ainda não entrou no app' using errcode = '22023'; end if;
  update app_codigos_acesso set expira_em = now()
   where contato_hash = p_contato_hash and finalidade = p_finalidade and usado_em is null and expira_em > now();
  insert into app_codigos_acesso (familia_id, contato_hash, codigo_hash, finalidade, gerado_por)
  values (p_familia, p_contato_hash, p_codigo_hash, p_finalidade, p_por);
end $$;

-- Confere e gasta o código. Depois de 5 erros ele para de valer. Devolve a família, ou nada.
create or replace function public.app_usar_codigo(p_contato_hash text, p_codigo_hash text, p_finalidade text)
returns table (familia_id bigint, gerado_por uuid)
language plpgsql volatile security definer set search_path = public as $$
declare c app_codigos_acesso;
begin
  select k.* into c from app_codigos_acesso k
   where k.contato_hash = p_contato_hash and k.finalidade = p_finalidade
     and k.usado_em is null and k.expira_em > now() and k.tentativas < 5
   order by k.criado_em desc limit 1 for update;
  if c.id is null then return; end if;
  if c.codigo_hash <> p_codigo_hash or not consentida(c.familia_id) then
    update app_codigos_acesso k set tentativas = k.tentativas + 1 where k.id = c.id;
    return;
  end if;
  update app_codigos_acesso k set usado_em = now() where k.id = c.id;
  return query select c.familia_id, c.gerado_por;
end $$;

-- ---------- 5. Quem pode chamar o quê ----------
revoke all on function public.app_minha_familia(), public.app_familia_resumo(), public.app_equipe_familias(),
  public.app_concluir_pedido(uuid), public.app_opera(), public.app_campo(), public.app_novo_id(),
  public.app_registrar_coleta(text, text, numeric, text, timestamptz, text, bigint),
  public.app_gravar_codigo(bigint, text, text, text, uuid), public.app_usar_codigo(text, text, text)
  from public, anon, authenticated;
grant execute on function public.app_minha_familia(), public.app_familia_resumo(), public.app_equipe_familias(),
  public.app_concluir_pedido(uuid), public.app_opera(), public.app_campo(),
  public.app_registrar_coleta(text, text, numeric, text, timestamptz, text, bigint) to authenticated;
grant execute on function public.app_gravar_codigo(bigint, text, text, text, uuid), public.app_usar_codigo(text, text, text) to service_role;

revoke all on public.app_acesso_familia, public.app_codigos_acesso, public.app_ouvidoria, public.app_ouvidores,
  public.app_pesquisa_respostas, public.app_agenda, public.app_avisos, public.app_pedidos from anon, authenticated;
grant all on public.app_acesso_familia, public.app_codigos_acesso, public.app_ouvidoria, public.app_ouvidores,
  public.app_pesquisa_respostas, public.app_agenda, public.app_avisos, public.app_pedidos to service_role;
grant select on public.app_acesso_familia, public.app_ouvidores to authenticated;
grant select, insert on public.app_ouvidoria, public.app_pesquisa_respostas, public.app_pedidos to authenticated;
grant update (status, resposta) on public.app_ouvidoria to authenticated;
grant select, insert, update, delete on public.app_agenda to authenticated;

-- ---------- 6. Segurança por linha ----------
alter table public.app_acesso_familia     enable row level security;
alter table public.app_codigos_acesso     enable row level security;
alter table public.app_ouvidoria          enable row level security;
alter table public.app_ouvidores          enable row level security;
alter table public.app_pesquisa_respostas enable row level security;
alter table public.app_agenda             enable row level security;
alter table public.app_avisos             enable row level security;
alter table public.app_pedidos            enable row level security;

drop policy if exists app_acesso_le on public.app_acesso_familia;
create policy app_acesso_le on public.app_acesso_familia for select to authenticated using (user_id = auth.uid());

drop policy if exists app_ouvidor_le on public.app_ouvidores;
create policy app_ouvidor_le on public.app_ouvidores for select to authenticated using (user_id = auth.uid());
drop policy if exists app_ouv_cria on public.app_ouvidoria;
create policy app_ouv_cria on public.app_ouvidoria for insert to authenticated
  with check (status = 'recebida' and resposta is null and ((anonimo and autor is null) or (not anonimo and autor = auth.uid())));
drop policy if exists app_ouv_le on public.app_ouvidoria;
create policy app_ouv_le on public.app_ouvidoria for select to authenticated
  using (autor = auth.uid() or exists (select 1 from public.app_ouvidores o where o.user_id = auth.uid()));
drop policy if exists app_ouv_resp on public.app_ouvidoria;
create policy app_ouv_resp on public.app_ouvidoria for update to authenticated
  using (exists (select 1 from public.app_ouvidores o where o.user_id = auth.uid()));

drop policy if exists app_pesq_cria on public.app_pesquisa_respostas;
create policy app_pesq_cria on public.app_pesquisa_respostas for insert to authenticated with check (autor = auth.uid());
drop policy if exists app_pesq_le on public.app_pesquisa_respostas;
create policy app_pesq_le on public.app_pesquisa_respostas for select to authenticated using (public.app_opera());

drop policy if exists app_age_le on public.app_agenda;
create policy app_age_le on public.app_agenda for select to authenticated using (publicado or public.app_opera());
drop policy if exists app_age_gr on public.app_agenda;
create policy app_age_gr on public.app_agenda for all to authenticated using (public.app_opera()) with check (public.app_opera());

-- app_avisos: a família lê pelo app_familia_resumo(); quem grava é a função enviar-aviso.

drop policy if exists app_ped_cria on public.app_pedidos;
create policy app_ped_cria on public.app_pedidos for insert to authenticated
  with check (autor = auth.uid() and status = 'aberto' and decidido_por is null
              and (public.app_campo() or familia_id = public.app_minha_familia()));
drop policy if exists app_ped_le on public.app_pedidos;
create policy app_ped_le on public.app_pedidos for select to authenticated using (autor = auth.uid() or public.app_opera());

commit;
