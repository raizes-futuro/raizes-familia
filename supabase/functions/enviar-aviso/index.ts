// Envia um aviso pelos canais que a pessoa escolheu: no app (tabela avisos + notificação push),
// WhatsApp (WhatsApp Business Cloud API, com modelo de mensagem aprovado) e SMS.
// Chame a partir de gatilhos do banco (ex.: entrega validada) ou do painel da equipe.
import { createClient } from 'npm:@supabase/supabase-js@2'

const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!)
const WA_TOKEN = Deno.env.get('WHATSAPP_TOKEN')          // token da Meta (WhatsApp Business)
const WA_PHONE_ID = Deno.env.get('WHATSAPP_PHONE_ID')    // id do número remetente
const WA_TEMPLATE = Deno.env.get('WHATSAPP_TEMPLATE') ?? 'aviso_raizes' // modelo aprovado, com 2 variáveis

Deno.serve(async req => {
  const { user_id, titulo, texto, tipo } = await req.json()
  await admin.from('app_avisos').insert({ user_id, titulo, texto, tipo })
  const { data: pref } = await admin.from('app_preferencias_aviso').select('*').eq('user_id', user_id).maybeSingle()

  if (pref?.whatsapp && pref.telefone && WA_TOKEN && WA_PHONE_ID) {
    await fetch(`https://graph.facebook.com/v21.0/${WA_PHONE_ID}/messages`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${WA_TOKEN}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        messaging_product: 'whatsapp', to: pref.telefone.replace(/\D/g, ''), type: 'template',
        template: { name: WA_TEMPLATE, language: { code: 'pt_BR' }, components: [{ type: 'body', parameters: [{ type: 'text', text: titulo }, { type: 'text', text: texto }] }] }
      })
    })
  }
  // SMS e push (Firebase Cloud Messaging) entram aqui do mesmo jeito, com o provedor escolhido.
  return Response.json({ ok: true })
})
