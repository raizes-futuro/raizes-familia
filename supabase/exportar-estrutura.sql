-- Exporta a ESTRUTURA do banco (sem nenhum dado de família).
-- Como usar: Supabase > SQL Editor > New query > cole tudo > Run.
-- Clique no resultado (uma célula só), copie e cole na conversa ou salve como estrutura.json.

with
cols as (
  select c.table_name as tabela,
         json_agg(json_build_object(
           'coluna', c.column_name, 'tipo', c.data_type, 'nulo', c.is_nullable,
           'padrao', c.column_default) order by c.ordinal_position) as colunas
  from information_schema.columns c
  where c.table_schema = 'public'
  group by c.table_name
),
tabs as (
  select t.table_name as tabela, t.table_type as tipo from information_schema.tables t
  where t.table_schema = 'public'
),
chaves as (
  select tc.table_name as tabela,
         json_agg(json_build_object('tipo', tc.constraint_type, 'nome', tc.constraint_name,
                  'def', pg_get_constraintdef(pc.oid))) as restricoes
  from information_schema.table_constraints tc
  join pg_constraint pc on pc.conname = tc.constraint_name
  join pg_namespace n on n.oid = pc.connamespace and n.nspname = 'public'
  where tc.table_schema = 'public'
  group by tc.table_name
),
visoes as (
  select viewname as tabela, definition as def from pg_views where schemaname = 'public'
),
rls as (
  select c.relname as tabela, c.relrowsecurity as rls_ligado from pg_class c
  join pg_namespace n on n.oid = c.relnamespace where n.nspname = 'public' and c.relkind = 'r'
),
politicas as (
  select tablename as tabela,
         json_agg(json_build_object('nome', policyname, 'acao', cmd, 'papeis', roles,
                  'usando', qual, 'checando', with_check)) as politicas
  from pg_policies where schemaname in ('public', 'storage')
  group by tablename
),
funcoes as (
  select json_agg(json_build_object('nome', p.proname, 'args', pg_get_function_arguments(p.oid),
         'retorna', pg_get_function_result(p.oid), 'security_definer', p.prosecdef,
         'corpo', left(p.prosrc, 4000))) as f
  from pg_proc p join pg_namespace n on n.oid = p.pronamespace
  where n.nspname = 'public'
),
gatilhos as (
  select json_agg(json_build_object('tabela', event_object_table, 'nome', trigger_name,
         'quando', action_timing || ' ' || event_manipulation, 'acao', action_statement)) as g
  from information_schema.triggers where trigger_schema = 'public'
),
buckets as (
  select json_agg(json_build_object('id', id, 'publico', public)) as b from storage.buckets
)
select json_build_object(
  'tabelas', (select json_agg(json_build_object(
      'tabela', t.tabela, 'tipo', t.tipo, 'rls', r.rls_ligado,
      'colunas', c.colunas, 'restricoes', k.restricoes, 'visao', v.def, 'politicas', p.politicas)
      order by t.tabela)
    from tabs t
    left join cols c using (tabela) left join chaves k using (tabela)
    left join visoes v using (tabela) left join rls r using (tabela)
    left join politicas p using (tabela)),
  'politicas_storage', (select politicas from politicas where tabela = 'objects'),
  'funcoes', (select f from funcoes),
  'gatilhos', (select g from gatilhos),
  'buckets', (select b from buckets),
  'provedores_auth', 'veja Authentication > Providers (telefone ligado?)'
) as estrutura;
