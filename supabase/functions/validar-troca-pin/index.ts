// Troca de PIN presencial: o código precisa ter sido gerado para o telefone de quem está logado.
import { admin, hashCodigo, quemChama, responder, servir } from '../_compartilhado/base.ts'

servir(async req => {
  const user = await quemChama(req)
  if (!user) return responder({ ok: false }, 401)
  const { codigo } = await req.json().catch(() => ({}))
  if (!/^\d{6}$/.test(String(codigo))) return responder({ ok: false }, 400)
  const { data: a } = await admin.from('app_acesso_familia').select('contato_hash').eq('user_id', user.id).eq('ativo', true).maybeSingle()
  if (!a) return responder({ ok: false }, 401)
  const { data, error } = await admin.rpc('app_usar_codigo', {
    p_contato_hash: a.contato_hash, p_codigo_hash: await hashCodigo(a.contato_hash, String(codigo)), p_finalidade: 'trocar_pin'
  })
  if (error) throw new Error(error.message)
  return data?.length ? responder({ ok: true }) : responder({ ok: false }, 401)
})
