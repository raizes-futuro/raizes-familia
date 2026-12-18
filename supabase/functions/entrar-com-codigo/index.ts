// A família entra com o telefone e o código que a agente passou. Devolve a sessão pronta.
// O login criado usa um endereço inventado: nem nome nem telefone vão para o banco.
import { admin, hashCodigo, hashContato, publico, responder, servir, telefoneValido } from '../_compartilhado/base.ts'

servir(async req => {
  const { telefone, codigo } = await req.json().catch(() => ({}))
  if (!telefoneValido(telefone) || !/^\d{6}$/.test(String(codigo))) return responder({ ok: false }, 400)
  const contato = await hashContato(telefone)
  const { data: usos, error } = await admin.rpc('app_usar_codigo', {
    p_contato_hash: contato, p_codigo_hash: await hashCodigo(contato, String(codigo)), p_finalidade: 'entrar'
  })
  if (error) throw new Error(error.message)
  const uso = usos?.[0]
  if (!uso) return responder({ ok: false }, 401)

  const { data: antigo } = await admin.from('app_acesso_familia').select('user_id').eq('contato_hash', contato).maybeSingle()
  let id = antigo?.user_id as string | undefined, email: string | undefined
  if (id) email = (await admin.auth.admin.getUserById(id)).data.user?.email
  else {
    email = `familia-${crypto.randomUUID()}@familia.invalid`
    const r = await admin.auth.admin.createUser({ email, email_confirm: true })
    if (r.error) throw new Error(r.error.message)
    id = r.data.user!.id
  }
  const v = await admin.from('app_acesso_familia').upsert({
    user_id: id, familia_id: uso.familia_id, contato_hash: contato, ativo: true, criado_por: uso.gerado_por
  })
  if (v.error) throw new Error(v.error.message)

  // Gera um passe de uso único e troca por uma sessão. Nenhum e-mail é enviado.
  const link = await admin.auth.admin.generateLink({ type: 'magiclink', email: email! })
  if (link.error) throw new Error(link.error.message)
  const s = await publico().auth.verifyOtp({ type: 'magiclink', token_hash: link.data.properties.hashed_token })
  if (s.error || !s.data.session) throw new Error(s.error?.message ?? 'sem sessão')
  return responder({ ok: true, access_token: s.data.session.access_token, refresh_token: s.data.session.refresh_token })
})
