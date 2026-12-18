-- =============================================================================
-- Fotos das coletas da família: para a Conferência e para o retreino da IA
-- =============================================================================
-- Rode DEPOIS das migrações 08 (fotos-coleta) e 10 (aceite-de-quem-coleta) do
-- painel e do coleta-com-ia.sql. Pode rodar de novo sem estragar nada.
--
-- A agente já é "coletor" no banco e envia pelas regras 08 e 10. A família não tem
-- papel de equipe, então precisa de duas regras dela:
--   1. aceitar (e retirar) o termo de quem coleta, na conta dela;
--   2. subir a foto de uma coleta que ELA enviou, com o aceite em vigor.
-- Ninguém da família vê foto nenhuma, nem a própria: ver continua só com a coordenação.
-- =============================================================================

-- 1. Aceite do termo. A retirada usa a regra aceite_retirar da migração 10, que vale para todos.
drop policy if exists aceite_registrar_familia on public.aceites_coletor;
create policy aceite_registrar_familia on public.aceites_coletor for insert to authenticated
  with check (user_id = auth.uid() and public.app_minha_familia() is not null);

-- 2. A família não lê evidencias_coleta (não há regra de leitura para ela), então a
--    conferência da coleta fica numa função que só responde sim ou não.
create or replace function public.app_posso_enviar_foto(nome text)
returns boolean language sql stable security definer set search_path = public as $$
  select public.app_minha_familia() is not null
     and nome ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.jpg$'
     and exists (
       select 1 from public.evidencias_coleta e
       where e.id::text = left(nome, 36)
         and e.enviado_por = auth.uid()
         and e.familia_id = public.app_minha_familia()
     )
     and exists (
       select 1 from public.aceites_coletor a
       where a.user_id = auth.uid() and a.retirado_em is null
     )
$$;
revoke all on function public.app_posso_enviar_foto(text) from public, anon;
grant execute on function public.app_posso_enviar_foto(text) to authenticated;

drop policy if exists fotos_coleta_enviar_familia on storage.objects;
create policy fotos_coleta_enviar_familia on storage.objects for insert to authenticated
  with check (bucket_id = 'fotos-coleta' and public.app_posso_enviar_foto(name));

-- Conferência: as três linhas devem aparecer.
select 'policy aceite_registrar_familia' as existe from pg_policies where policyname = 'aceite_registrar_familia'
union all
select 'policy fotos_coleta_enviar_familia' from pg_policies where policyname = 'fotos_coleta_enviar_familia'
union all
select 'função app_posso_enviar_foto' from pg_proc where proname = 'app_posso_enviar_foto';
