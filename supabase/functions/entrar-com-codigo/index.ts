// Entrar com o código de uso único gerado pela agente.
// Confere o código (guardado só como hash), marca como usado e devolve a SESSÃO pronta
// (access_token e refresh_token). A senha temporária nunca sai do servidor e é trocada a cada uso.
import { createClient } from 'npm:@supabase/supabase-js@2'

const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!)
const publico = () => createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_ANON_KEY')!, { auth: { persistSession: false } })
const hash = async (t: string) => Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(t)))).map(b => b.toString(16).padStart(2, '0')).join('')

Deno.serve(async req => {
  const { telefone, codigo } = await req.json().catch(() => ({}))
  if (!telefone || !/^\d{4,6}$/.test(String(codigo))) return Response.json({ ok: false }, { status: 400 })

  const { data: cod } = await admin.from('app_codigos_acesso').select('*')
    .eq('telefone', telefone).eq('finalidade', 'entrar').is('usado_em', null).gt('expira_em', new Date().toISOString())
    .order('expira_em', { ascending: false }).limit(1).maybeSingle()
  if (!cod || cod.codigo_hash !== await hash(`${telefone}:${codigo}`)) return Response.json({ ok: false }, { status: 401 })

  // encontra ou cria o usuário pelo telefone
  const { data: lista } = await admin.auth.admin.listUsers({ page: 1, perPage: 1000 })
  let user = lista?.users.find(u => u.phone === telefone.replace('+', ''))
  const senhaTemporaria = crypto.randomUUID()
  if (!user) {
    const r = await admin.auth.admin.createUser({ phone: telefone, phone_confirm: true, password: senhaTemporaria })
    user = r.data.user!
  } else {
    await admin.auth.admin.updateUserById(user.id, { password: senhaTemporaria })
  }
  await admin.from('app_codigos_acesso').update({ usado_em: new Date().toISOString() }).eq('id', cod.id)
  // liga este login ao código da família (a família continua sem nome no banco)
  await admin.from('app_acesso_familia').upsert({ user_id: user.id, familia_id: cod.familia_id, ativo: true, criado_por: cod.gerado_por })
  const { data: ses, error } = await publico().auth.signInWithPassword({ phone: telefone, password: senhaTemporaria })
  await admin.auth.admin.updateUserById(user.id, { password: crypto.randomUUID() }) // invalida a senha usada
  if (error || !ses.session) return Response.json({ ok: false }, { status: 500 })
  return Response.json({ ok: true, access_token: ses.session.access_token, refresh_token: ses.session.refresh_token })
})
