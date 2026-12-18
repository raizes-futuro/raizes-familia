/*
 * Supabase de mentira, para testar sem tocar em nenhum projeto real.
 * O banco é um Postgres de verdade (PGlite) com as migrações do painel + o complemento deste app.
 * As funções de supabase/functions rodam como estão. Só o login e a API REST são imitados, com o mínimo que o app usa:
 * por isso este teste não substitui a conferência num projeto de teste do Supabase.
 */
import http from 'node:http'
import fs from 'node:fs'
import path from 'node:path'
import { registerHooks } from 'node:module'
import { randomUUID } from 'node:crypto'
import { fileURLToPath } from 'node:url'
import { PGlite } from '@electric-sql/pglite'

const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const PAINEL = process.env.RAIZES_PAINEL || path.resolve(RAIZ, '../../raizes-do-futuro-mvp')
export const ANON = 'chave-anon', SERVICO = 'chave-servico'

const lit = v => v === null || v === undefined ? 'null' : `'${(typeof v === 'object' ? JSON.stringify(v) : String(v)).replace(/'/g, "''")}'`
const col = c => { if (!/^[a-z_][a-z0-9_]*$/.test(c)) throw new Error('nome inválido: ' + c); return `"${c}"` }
const b64 = o => Buffer.from(JSON.stringify(o)).toString('base64url')

export async function criarBanco() {
  const db = new PGlite()
  await db.exec(`
    create role anon; create role authenticated; create role service_role bypassrls;
    create schema auth;
    create table auth.users (id uuid primary key default gen_random_uuid(), email text unique);
    create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('t.uid', true), '')::uuid $$;
    grant usage on schema auth, public to anon, authenticated, service_role;
    alter default privileges in schema public grant all on tables to anon, authenticated, service_role;
    alter default privileges in schema public grant all on sequences to anon, authenticated, service_role;
    alter default privileges in schema public grant execute on functions to anon, authenticated, service_role;
    -- O Storage do Supabase, só no que as regras das fotos usam: a linha de cada arquivo, com RLS.
    create schema storage;
    create table storage.buckets (id text primary key, name text, public boolean, file_size_limit bigint, allowed_mime_types text[]);
    create table storage.objects (id uuid primary key default gen_random_uuid(), bucket_id text references storage.buckets(id), name text not null,
      owner uuid default auth.uid(), created_at timestamptz default now(), unique (bucket_id, name));
    alter table storage.objects enable row level security;
    grant usage on schema storage to anon, authenticated, service_role;
    grant select, insert on storage.objects to authenticated; grant all on storage.objects to service_role;`)
  const M = path.join(PAINEL, 'supabase/migracoes')
  /* As fotos para a coordenação (08 e 10) entram quando o painel tem a 10 (o termo de quem coleta). */
  const comFotos = fs.existsSync(path.join(M, '10-aceite-de-quem-coleta.sql'))
  await db.exec(fs.readFileSync(path.join(PAINEL, 'supabase/schema.sql'), 'utf8'))
  for (const f of fs.readdirSync(M).sort()) if ((comFotos ? /^(0\d|1[0-2])-/ : /^(0[1-79]|1[12])-/).test(f)) await db.exec(fs.readFileSync(path.join(M, f), 'utf8')) // 08 e 10 são das fotos da coordenação
  const complemento = fs.readFileSync(path.join(RAIZ, 'supabase/schema-complemento.sql'), 'utf8')
  await db.exec(complemento); await db.exec(complemento) // tem de poder rodar duas vezes
  /* A coleta com IA do app precisa da migração 12 do painel (a coluna familia_id da coleta). */
  const [m12] = (await db.query(`select 1 from information_schema.columns where table_name = 'evidencias_coleta' and column_name = 'familia_id'`)).rows
  if (m12) { const ia = fs.readFileSync(path.join(RAIZ, 'supabase/coleta-com-ia.sql'), 'utf8'); await db.exec(ia); await db.exec(ia) }
  if (m12 && comFotos) { const f = fs.readFileSync(path.join(RAIZ, 'supabase/fotos-da-familia.sql'), 'utf8'); await db.exec(f); await db.exec(f) }
  db.comFotos = Boolean(m12 && comFotos)
  return db
}

export async function subir({ porta = 0 } = {}) {
  const db = await criarBanco()
  let fila = Promise.resolve()
  /* Roda uma consulta como alguém: anon, uma pessoa logada ou o servidor. */
  const como = (quem, sql) => (fila = fila.catch(() => {}).then(async () => {
    const papel = quem === 'anon' ? 'anon' : quem === 'servico' ? 'service_role' : 'authenticated'
    await db.exec(`select set_config('t.uid', '${papel === 'authenticated' ? quem : ''}', false); set role ${papel};`)
    try { return (await db.query(sql)).rows } finally { await db.exec('reset role') }
  }))
  const admin = sql => (fila = fila.catch(() => {}).then(async () => (await db.query(sql)).rows))

  const senhas = new Map(), passes = new Map(), sessoes = new Map(), funcoes = {}
  const usuario = async id => (await admin(`select id, email from auth.users where id = ${lit(id)}`))[0]
  const sessao = async id => {
    const exp = Math.floor(Date.now() / 1000) + 3600
    const t = `${b64({ alg: 'HS256', typ: 'JWT' })}.${b64({ sub: id, role: 'authenticated', exp, jti: randomUUID() })}.c2luYWw`
    const r = randomUUID(); sessoes.set(t, id); sessoes.set(r, id)
    return { access_token: t, refresh_token: r, token_type: 'bearer', expires_in: 3600, expires_at: exp, user: { aud: 'authenticated', role: 'authenticated', app_metadata: {}, user_metadata: {}, ...(await usuario(id)) } }
  }
  const criarUsuario = async (email, senha) => { const [u] = await admin(`insert into auth.users(email) values (${lit(email)}) returning id`); if (senha) senhas.set(email, senha); return u.id }

  const estado = { fora: false } // true = servidor fora do ar; 'mudo' = aceita a chamada e nunca responde (sinal ruim)
  const srv = http.createServer(async (q, r) => {
    const u = new URL(q.url, 'http://x'); let corpo = ''
    for await (const p of q) corpo += p
    const cab = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*', 'content-type': 'application/json' }
    const ok = (o, st = 200) => { r.writeHead(st, cab); r.end(st === 204 ? undefined : JSON.stringify(o)) }
    if (estado.fora === 'mudo') return
    if (estado.fora) return r.socket.destroy()
    try {
      const tok = (q.headers.authorization || '').replace('Bearer ', '')
      const quem = tok === SERVICO ? 'servico' : sessoes.get(tok) || 'anon'
      const [, parte, , ...resto] = u.pathname.split('/'), alvo = resto.join('/')

      /* Storage: subir arquivo. Responde como o Supabase: 400 com o statusCode de verdade no corpo. */
      if (parte === 'storage' && q.method === 'POST' && alvo.startsWith('object/')) {
        const [, balde, ...nome] = alvo.split('/')
        try {
          await como(quem, `insert into storage.objects (bucket_id, name) values (${lit(balde)}, ${lit(decodeURIComponent(nome.join('/')))})`)
          return ok({ Key: `${balde}/${nome.join('/')}` })
        } catch (e) {
          if (e.code === '23505') return ok({ statusCode: '409', error: 'Duplicate', message: 'The resource already exists' }, 400)
          if (e.code === '42501') return ok({ statusCode: '403', error: 'Unauthorized', message: 'new row violates row-level security policy' }, 400)
          throw e
        }
      }
      const j = corpo ? JSON.parse(corpo) : {}

      if (parte === 'functions') {
        const h = funcoes[alvo]; if (!h) return ok({}, 404)
        const resp = await h(new Request('http://x' + q.url, { method: q.method, headers: q.headers, body: q.method === 'POST' ? corpo : undefined }))
        r.writeHead(resp.status, Object.fromEntries(resp.headers)); return r.end(await resp.text()) // CORS daqui é o da própria função
      }
      if (q.method === 'OPTIONS') return ok({}, 204)

      if (parte === 'auth') {
        if (alvo === 'token' && u.searchParams.get('grant_type') === 'password') {
          if (!senhas.has(j.email) || senhas.get(j.email) !== j.password) return ok({ code: 400, error_code: 'invalid_credentials', msg: 'Invalid login credentials' }, 400)
          return ok(await sessao((await admin(`select id from auth.users where email = ${lit(j.email)}`))[0].id))
        }
        if (alvo === 'token') return sessoes.has(j.refresh_token) ? ok(await sessao(sessoes.get(j.refresh_token))) : ok({ msg: 'x' }, 400)
        if (alvo === 'user') return quem === 'anon' || quem === 'servico' ? ok({ msg: 'x' }, 401) : ok(await usuario(quem))
        if (alvo === 'logout') { sessoes.delete(tok); return ok({}, 204) }
        if (alvo === 'verify') { const id = passes.get(j.token_hash); passes.delete(j.token_hash); return id ? ok(await sessao(id)) : ok({ msg: 'x' }, 403) }
        if (quem !== 'servico') return ok({ msg: 'not admin' }, 403)
        if (alvo === 'admin/users') return ok(await usuario(await criarUsuario(j.email)))
        if (alvo === 'admin/generate_link') {
          const [x] = await admin(`select id, email from auth.users where email = ${lit(j.email)}`), h = randomUUID(); passes.set(h, x.id)
          return ok({ ...x, action_link: 'x', email_otp: '', hashed_token: h, redirect_to: '', verification_type: 'magiclink' })
        }
        if (alvo.startsWith('admin/users/')) return ok(await usuario(alvo.slice(12)))
        return ok({}, 404)
      }

      // ---- REST ----
      if (alvo.startsWith('rpc/')) {
        const fn = col(alvo.slice(4)), args = Object.entries(j).map(([k, v]) => `${col(k)} => ${lit(v)}`).join(', ')
        const [meta] = await admin(`select proretset as conjunto, prorettype = 'void'::regtype as vazio from pg_proc where proname = ${lit(alvo.slice(4))} and pronamespace = 'public'::regnamespace`)
        if (!meta) return ok({ code: 'PGRST202', message: 'função não existe' }, 404)
        if (meta.conjunto) return ok(JSON.parse((await como(quem, `select coalesce(json_agg(t), '[]')::text as j from public.${fn}(${args}) t`))[0].j))
        const [x] = await como(quem, `select to_jsonb(public.${fn}(${args}))::text as j`)
        return meta.vazio ? ok(null, 204) : ok(JSON.parse(x.j))
      }
      const t = `public.${col(alvo)}`
      const filtros = [...u.searchParams].filter(([k]) => !['select', 'order', 'limit', 'columns', 'on_conflict'].includes(k)).map(([k, v]) => {
        if (v.startsWith('eq.')) return `${col(k)} = ${lit(v.slice(3))}`
        if (v.startsWith('in.(')) return `${col(k)} in (${v.slice(4, -1).split(',').map(lit)})`
        if (v === 'is.null') return `${col(k)} is null`
        throw new Error('filtro não imitado: ' + v)
      })
      const onde = filtros.length ? ' where ' + filtros.join(' and ') : ''
      if (q.method === 'GET') {
        const cols = (u.searchParams.get('select') || '*').split(',').map(c => c === '*' ? '*' : col(c)).join(', ')
        const ord = u.searchParams.get('order'), lim = u.searchParams.get('limit')
        const rows = JSON.parse((await como(quem, `select coalesce(json_agg(t), '[]')::text as j from (select ${cols} from ${t}${onde}${ord ? ' order by ' + ord.split(',').map(o => col(o.split('.')[0]) + (o.includes('.desc') ? ' desc' : '')).join(', ') : ''}${lim ? ' limit ' + Number(lim) : ''}) t`))[0].j)
        if ((q.headers.accept || '').includes('pgrst.object')) return rows.length === 1 ? ok(rows[0]) : ok({ code: 'PGRST116', details: `The result contains ${rows.length} rows`, message: 'x' }, 406)
        return ok(rows)
      }
      if (q.method === 'POST') {
        const l = Array.isArray(j) ? j : [j], ks = Object.keys(l[0])
        const juntar = (q.headers.prefer || '').includes('merge-duplicates'), ignorar = (q.headers.prefer || '').includes('ignore-duplicates')
        const [pk] = await admin(`select a.attname from pg_index i join pg_attribute a on a.attrelid = i.indrelid and a.attnum = any(i.indkey) where i.indrelid = '${t}'::regclass and i.indisprimary`)
        await como(quem, `insert into ${t} (${ks.map(col)}) values ${l.map(o => `(${ks.map(k => lit(o[k]))})`)}${juntar ? ` on conflict (${pk.attname}) do update set ${ks.map(k => `${col(k)} = excluded.${col(k)}`)}` : ignorar ? ` on conflict (${pk.attname}) do nothing` : ''}`)
        return ok(null, 201)
      }
      if (q.method === 'PATCH') {
        await como(quem, `update ${t} set ${Object.entries(j).map(([k, v]) => `${col(k)} = ${lit(v)}`)}${onde}`)
        return ok(null, 204)
      }
      return ok({}, 405)
    } catch (e) {
      const st = e.code === '42501' ? (String(q.headers.authorization).includes(ANON) ? 401 : 403) : e.code === '23505' ? 409 : e.code ? 400 : 500
      if (!e.code) console.error(q.method, q.url, e)
      return ok({ code: e.code || null, message: e.message, details: null, hint: null }, st)
    }
  })
  await new Promise(f => srv.listen(porta, '127.0.0.1', f))
  const url = `http://127.0.0.1:${srv.address().port}`

  // As funções do servidor foram feitas para o Deno; aqui ele é imitado só no que elas usam.
  registerHooks({ resolve: (esp, ctx, prox) => prox(esp.startsWith('npm:@supabase/supabase-js') ? '@supabase/supabase-js' : esp, ctx) })
  const env = { SUPABASE_URL: url, SUPABASE_SERVICE_ROLE_KEY: SERVICO, SUPABASE_ANON_KEY: ANON, FAMILIA_SEGREDO: 'segredo-de-teste-com-mais-de-32-letras' }
  for (const n of ['gerar-codigo', 'entrar-com-codigo', 'validar-troca-pin', 'enviar-aviso']) {
    globalThis.Deno = { env: { get: k => env[k] }, serve: h => { funcoes[n] = h } }
    await import(`../supabase/functions/${n}/index.ts`)
  }
  return { url, db, como, admin, criarUsuario, estado, lit, fechar: async () => { srv.closeAllConnections(); srv.close(); await db.close() } }
}

/* Uma equipe e três famílias, como o painel grava. A terceira retirou a autorização. */
export async function popular(S) {
  const equipe = {}
  for (const p of ['coletor', 'validador', 'gestor']) {
    equipe[p] = await S.criarUsuario(`${p}@teste.local`, 'senha-de-teste')
    await S.admin(`insert into papeis(user_id, papel, nome) values ('${equipe[p]}', '${p}', 'Pessoa de teste')`)
  }
  const V = equipe.validador
  for (const [id, cod] of [[1001, 'RDF-001'], [1002, 'RDF-002'], [1003, 'RDF-003']]) {
    await S.admin(`insert into consentimentos(id, familia_id, versao_termo, finalidades, forma, termo_hash, coletado_por) values (${id}, ${id}, 'v1', '{renda}', 'presencial-assinado', 'x', '${V}')`)
    await S.admin(`insert into familias(id, codigo, criancas) values (${id}, '${cod}', 2)`)
  }
  await S.admin(`update consentimentos set revogado_em = now() where familia_id = 1003`)
  await S.admin(`insert into coletas(id, coletor, material, kg, local, data, status, familia_id) values
    (5001, 'RDF-001', 'Plástico PET', 18.6, 'Praia Norte, Salvador', current_date, 'validada', 1001),
    (5002, 'RDF-001', 'Vidro', 7.2, 'Centro, Recife', current_date, 'pendente', 1001),
    (5003, 'RDF-002', 'Vidro', 99, 'Outra família', current_date, 'validada', 1002)`)
  await S.admin(`insert into transacoes(signature, seq, slot, tipo, descricao, prev_signature) select 'tx' || n, n, n, 't', 'd', 'p' from generate_series(1, 4) n`)
  await S.admin(`insert into extrato(familia_id, descricao, valor, transacao_sig) values
    (1001, 'Renda da sua coleta, 18.6 kg de plástico pet', 98.40, 'tx1'), (1001, 'Bônus de dezembro, vacinação em dia', 60, 'tx2'),
    (1001, 'Retirada pelo Pix', -50, 'tx3'), (1002, 'Renda da sua coleta', 500, 'tx4')`)
  await S.admin(`insert into condicoes(id, familia_id, mes, tipo, status) values
    (1, 1001, 'Novembro', 'Consulta', 'pendente'), (2, 1001, 'Dezembro', 'Vacinação em dia (2 crianças)', 'liberada'),
    (3, 1001, 'Dezembro', 'Matrícula escolar (2 crianças)', 'comprovada'), (4, 1001, 'Dezembro', 'Frequência escolar', 'pendente')`)
  await S.admin(`insert into propostas(id, familia_id, condicao_id, valor, status) values (1, 1001, 3, 60, 'reservada')`)
  await S.admin(`insert into app_agenda(data, hora, titulo, local, tipo) values (current_date + 3, '7h', 'Mutirão de coleta', 'Praia Norte', 'mutirao'), (current_date - 3, '7h', 'Já passou', 'x', 'mutirao')`)
  return equipe
}
