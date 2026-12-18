// Validadora ou gestora gera um código de uso único (entrar no app ou trocar o PIN) para uma família.
// O número volta uma vez para a tela; no banco fica só embaralhado.
import { admin, hashCodigo, hashContato, papelDe, quemChama, responder, servir, telefoneValido } from '../_compartilhado/base.ts'

servir(async req => {
  const user = await quemChama(req)
  if (!user) return responder({ ok: false }, 401)
  if (!['validador', 'gestor'].includes(await papelDe(user.id) ?? '')) return responder({ ok: false }, 403)
  const { telefone, finalidade, familia_id } = await req.json().catch(() => ({}))
  if (!telefoneValido(telefone) || !familia_id || !['entrar', 'trocar_pin'].includes(finalidade)) return responder({ ok: false }, 400)

  const codigo = String(crypto.getRandomValues(new Uint32Array(1))[0] % 900000 + 100000)
  const contato = await hashContato(telefone)
  const { error } = await admin.rpc('app_gravar_codigo', {
    p_familia: familia_id, p_contato_hash: contato, p_codigo_hash: await hashCodigo(contato, codigo), p_finalidade: finalidade, p_por: user.id
  })
  if (error) return responder({ ok: false, erro: finalidade === 'trocar_pin' ? 'sem_acesso' : 'sem_familia' }, 422)
  return responder({ ok: true, codigo, expira_em_min: 30 })
})
