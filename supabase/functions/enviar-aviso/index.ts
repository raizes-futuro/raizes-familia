// Validadora ou gestora manda um aviso para os celulares de uma família. Aparece na tela Avisos do app.
// WhatsApp e SMS ficaram de fora: exigiriam guardar o telefone, e o banco não guarda.
import { admin, papelDe, quemChama, responder, servir } from '../_compartilhado/base.ts'

servir(async req => {
  const user = await quemChama(req)
  if (!user) return responder({ ok: false }, 401)
  if (!['validador', 'gestor'].includes(await papelDe(user.id) ?? '')) return responder({ ok: false }, 403)
  const { familia_id, titulo, texto, tipo } = await req.json().catch(() => ({}))
  if (!familia_id || !titulo || String(titulo).length > 80 || String(texto ?? '').length > 400) return responder({ ok: false }, 400)
  const { data: logins } = await admin.from('app_acesso_familia').select('user_id').eq('familia_id', familia_id).eq('ativo', true)
  if (!logins?.length) return responder({ ok: false, erro: 'sem_app' }, 422)
  const { error } = await admin.from('app_avisos').insert(logins.map(l => ({ user_id: l.user_id, titulo, texto, tipo: tipo ?? 'ok' })))
  if (error) throw new Error(error.message)
  return responder({ ok: true, enviados: logins.length })
})
