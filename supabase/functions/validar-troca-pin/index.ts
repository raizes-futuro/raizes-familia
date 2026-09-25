// Troca de PIN presencial: a agente gera um código com finalidade 'trocar_pin' na frente da pessoa.
// O app só libera criar um PIN novo se este código for válido para o telefone da sessão.
import { createClient } from 'npm:@supabase/supabase-js@2'

const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!)
const hash = async (t: string) => Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(t)))).map(b => b.toString(16).padStart(2, '0')).join('')

Deno.serve(async req => {
  const jwt = req.headers.get('Authorization')?.replace('Bearer ', '')
  const { data: u } = await admin.auth.getUser(jwt)
  const { codigo } = await req.json().catch(() => ({}))
  if (!u?.user?.phone || !codigo) return Response.json({ ok: false }, { status: 401 })
  const telefone = '+' + u.user.phone
  const { data: cod } = await admin.from('app_codigos_acesso').select('*')
    .eq('telefone', telefone).eq('finalidade', 'trocar_pin').is('usado_em', null).gt('expira_em', new Date().toISOString())
    .order('expira_em', { ascending: false }).limit(1).maybeSingle()
  if (!cod || cod.codigo_hash !== await hash(`${telefone}:${codigo}`)) return Response.json({ ok: false }, { status: 401 })
  await admin.from('app_codigos_acesso').update({ usado_em: new Date().toISOString() }).eq('id', cod.id)
  return Response.json({ ok: true })
})
