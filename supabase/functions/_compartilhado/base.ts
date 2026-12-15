// Peças comuns das funções do servidor.
import { createClient } from 'npm:@supabase/supabase-js@2'

const url = Deno.env.get('SUPABASE_URL')!
const semSessao = { auth: { persistSession: false, autoRefreshToken: false } }
export const admin = createClient(url, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, semSessao)
export const publico = () => createClient(url, Deno.env.get('SUPABASE_ANON_KEY')!, semSessao)

// O app roda em outro endereço (site ou celular). Sem isto o navegador bloqueia a chamada.
// "*" é seguro aqui: nenhuma função usa cookie, todas exigem código ou sessão no cabeçalho.
const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS'
}
export const responder = (corpo: unknown, status = 200) => Response.json(corpo, { status, headers: cors })
export const servir = (fn: (req: Request) => Promise<Response>) => Deno.serve(async req => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors })
  if (req.method !== 'POST') return responder({ ok: false }, 405)
  try { return await fn(req) } catch (e) { console.error((e as Error).message); return responder({ ok: false }, 500) }
})

// O telefone nunca é gravado. Com um segredo do servidor ele vira um código que não dá para desfazer.
const segredo = Deno.env.get('FAMILIA_SEGREDO') ?? ''
const hmac = async (texto: string) => {
  if (segredo.length < 32) throw new Error('FAMILIA_SEGREDO ausente ou curto (mínimo 32 caracteres)')
  const te = new TextEncoder()
  const chave = await crypto.subtle.importKey('raw', te.encode(segredo), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign'])
  const b = await crypto.subtle.sign('HMAC', chave, te.encode(texto))
  return [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, '0')).join('')
}
export const telefoneValido = (t: unknown) => /^\+55\d{10,11}$/.test(String(t))
export const hashContato = (telefone: string) => hmac(`contato:${telefone}`)
export const hashCodigo = (contato: string, codigo: string) => hmac(`codigo:${contato}:${codigo}`)

export async function quemChama(req: Request) {
  const jwt = req.headers.get('Authorization')?.replace('Bearer ', '')
  if (!jwt) return null
  const { data } = await admin.auth.getUser(jwt)
  return data?.user ?? null
}
export async function papelDe(userId: string) {
  const { data } = await admin.from('papeis').select('papel').eq('user_id', userId).maybeSingle()
  return data?.papel as string | undefined
}
