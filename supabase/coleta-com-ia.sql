-- ===========================================================================
-- COLETA COM IA NO APP DA FAMÍLIA
--
-- O app da família passa a registrar a coleta do mesmo jeito que o app de campo:
-- foto, sugestão da IA, peso, local pelo GPS e assinatura do aparelho. A coleta
-- vai para `evidencias_coleta`, a Conferência da coordenação aprova, e o gatilho
-- da migração 12 transforma a aprovada em entrega da família. Um caminho só:
-- a mesma coleta não entra duas vezes.
--
-- O QUE ESTE ARQUIVO FAZ
--   1. A família pode ENVIAR coleta, só em nome dela mesma (a equipe já podia,
--      pela policy da migração 07).
--   2. A entrega que nasce de uma coleta aprovada leva o id da coleta em
--      `id_local`, para o app ligar a entrega à foto que ficou no celular.
--   3. A família vê as próprias coletas que ainda estão na conferência ou que não
--      foram aprovadas. Só material, peso, dia e situação: nunca o registro
--      inteiro, nem a justificativa interna da conferência.
--
-- NADA DE DINHEIRO AQUI. A renda continua vindo da venda, depois da aprovação.
--
-- Ordem: migrações 07, 11 e 12 do painel, depois schema-complemento.sql, depois
-- este arquivo. Pode rodar mais de uma vez.
-- ===========================================================================

begin;

-- 1. A família envia a própria coleta -----------------------------------------
drop policy if exists evid_registrar_familia on public.evidencias_coleta;
create policy evid_registrar_familia on public.evidencias_coleta for insert to authenticated
  with check (
    app_minha_familia() is not null
    and familia_id = app_minha_familia()
    and enviado_por = auth.uid()
    and revisao is null and revisado_por is null and revisado_em is null
  );

-- 2. A entrega aprovada leva o id da coleta ------------------------------------
create or replace function public.app_entrega_com_id_da_coleta() returns trigger
language plpgsql set search_path = public as $$
begin
  if new.evidencia_id is not null and new.id_local is null then
    new.id_local := new.evidencia_id::text;
  end if;
  return new;
end $$;
revoke all on function public.app_entrega_com_id_da_coleta() from public, anon, authenticated;

drop trigger if exists entrega_com_id_da_coleta on public.coletas;
create trigger entrega_com_id_da_coleta before insert on public.coletas
  for each row execute function public.app_entrega_com_id_da_coleta();

-- 3. O que a família vê da conferência -----------------------------------------
-- Aprovadas não entram: elas já aparecem como entrega, em app_familia_resumo().
create or replace function public.app_coletas_em_conferencia() returns table (
  id uuid, dia date, material text, kg numeric, situacao text)
language plpgsql stable security definer set search_path = public as $$
declare fid bigint := app_minha_familia();
begin
  if fid is null then return; end if;
  return query
    select e.id, e.data_lote,
           case e.material
             when 'PET' then 'Plástico PET' when 'plastico' then 'Plástico misto'
             when 'aluminio' then 'Alumínio' when 'vidro' then 'Vidro'
             when 'papelao' then 'Papel/Papelão' else 'Outros' end,
           e.peso_kg,
           case when e.revisao is null then 'conferindo' else 'recusada' end
      from evidencias_coleta e
     where e.familia_id = fid
       and (e.revisao is null or e.revisao->>'decisao' = 'rejeitado')
       and e.recebido_em > now() - interval '120 days'
     order by e.recebido_em desc
     limit 100;
end $$;

revoke all on function public.app_coletas_em_conferencia() from public, anon, authenticated;
grant execute on function public.app_coletas_em_conferencia() to authenticated;

commit;

notify pgrst, 'reload schema';

-- ---------------------------------------------------------------- conferência
-- Deve voltar 3 linhas.
select 'policy evid_registrar_familia' as existe from pg_policies where policyname = 'evid_registrar_familia'
union all
select 'gatilho entrega_com_id_da_coleta' from pg_trigger where tgname = 'entrega_com_id_da_coleta'
union all
select 'função app_coletas_em_conferencia' from pg_proc where proname = 'app_coletas_em_conferencia';
