// A agente gera um código de uso único (entrar no app ou trocar PIN) para o telefone de uma família.
// Só quem tem papel 'validador' ou 'gestor' em papeis pode chamar. O código volta uma vez para a tela da agente e é guardado só como hash.
import { createClient } from 'npm:@supabase/supabase-js@2'

const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!)
const hash = async (t: string) => Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(t)))).map(b => b.toString(16).padStart(2, '0')).join('')

Deno.serve(async req => {
  const jwt = req.headers.get('Authorization')?.replace('Bearer ', '')
  const { data: u } = await admin.auth.getUser(jwt)
  if (!u?.user) return Response.json({ ok: false }, { status: 401 })
  // papel vem da tabela papeis, a mesma do painel (ajuste 'user_id' se a coluna tiver outro nome)
  const { data: p } = await admin.from('papeis').select('papel').eq('user_id', u.user.id).maybeSingle()
  if (!['validador', 'gestor'].includes(p?.papel)) return Response.json({ ok: false }, { status: 403 })
  const { telefone, finalidade, familia_id } = await req.json()
  if (!telefone || !familia_id || !['entrar', 'trocar_pin'].includes(finalidade)) return Response.json({ ok: false }, { status: 400 })
  const codigo = String(crypto.getRandomValues(new Uint32Array(1))[0] % 900000 + 100000)
  const { error } = await admin.from('app_codigos_acesso').insert({ telefone, finalidade, codigo_hash: await hash(`${telefone}:${codigo}`), gerado_por: u.user.id, familia_id })
  // Se não gravou (ex.: familia_id que não existe no servidor), não devolve um código que não vai funcionar.
  if (error) return Response.json({ ok: false, erro: 'nao_gravou' }, { status: 422 })
  return Response.json({ ok: true, codigo, expira_em_min: 30 })
})
