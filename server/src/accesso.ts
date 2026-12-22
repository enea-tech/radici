// Le pagine del centralino: consenso per Claude, collegamento dell'app, ritorno da GitHub.
import { AuthorizationError, authorizationErrorRedirect, CimdFetchError } from '@cloudflare/workers-oauth-provider'
import { ammesso, casuale, concludiAccessoApp, ErroreHttp, iniziaAccessoApp, PREFISSO_APP, PRIVATO, soloClaude, type UtenteGitHub } from './collega'
import type { Env } from './index'
import type { Magazzino } from './magazzino'

const COOKIE_MODULO = '__Host-radici-collega'
const COOKIE_STATO = '__Host-radici-stato'
const CODICE = /^[A-Z0-9]{4}-[A-Z0-9]{4}$/

const esc = (v: string) => v.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`)

function pagina(titolo: string, corpo: string, status = 200, headers = new Headers()): Response {
  headers.set('Content-Type', 'text/html; charset=utf-8')
  headers.set('Content-Security-Policy', "default-src 'none'; style-src 'unsafe-inline'; frame-ancestors 'none'")
  headers.set('X-Frame-Options', 'DENY')
  headers.set('Cache-Control', 'no-store')
  headers.set('Referrer-Policy', 'no-referrer')
  const html = `<!doctype html>
<html lang="it"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(titolo)} · Radici</title>
<style>
body{margin:0;background:#0e1b2c;color:#ead9b5;font:1.0625rem/1.5 system-ui,-apple-system,sans-serif}
main{max-width:30rem;margin:0 auto;padding:2rem 1.25rem}
h1{font-size:1.5rem;line-height:1.25;margin:0 0 1rem}
p{margin:0 0 1rem}
strong,.codice{color:#ffb627}
.codice{display:block;font-size:2rem;letter-spacing:.15em;font-weight:700;margin:.5rem 0 1rem}
.avviso{background:#16283d;border-left:4px solid #ffb627;padding:.75rem 1rem}
form{display:flex;flex-wrap:wrap;gap:.75rem;margin-top:1.5rem}
button{min-height:48px;padding:0 1.25rem;border-radius:.75rem;border:2px solid #ffb627;font:inherit;font-weight:700;cursor:pointer}
.si{background:#ffb627;color:#0e1b2c}.no{background:transparent;color:#ead9b5}
button:focus-visible{outline:3px solid #ead9b5;outline-offset:3px}
</style></head>
<body><main><h1>${esc(titolo)}</h1>${corpo}</main></body></html>`
  return new Response(html, { status, headers })
}

const cookie = (nome: string, valore: string, secondi = 600) => `${nome}=${valore}; Max-Age=${secondi}; Path=/; Secure; HttpOnly; SameSite=Lax`
const leggiCookie = (req: Request, nome: string) =>
  req.headers.get('Cookie')?.split(/;\s*/).find((c) => c.startsWith(`${nome}=`))?.slice(nome.length + 1) ?? null

async function s256(verifier: string): Promise<string> {
  const h = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier)))
  return btoa(String.fromCharCode(...h)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}

async function versoGitHub(env: Env, origine: string, stato: string, verifier: string, headers = new Headers()): Promise<Response> {
  const q = new URLSearchParams({
    client_id: env.GITHUB_CLIENT_ID,
    redirect_uri: `${origine}/callback`,
    state: stato,
    code_challenge: await s256(verifier),
    code_challenge_method: 'S256',
    allow_signup: 'false',
  })
  headers.set('Location', `https://github.com/login/oauth/authorize?${q}`)
  return new Response(null, { status: 302, headers })
}

/** Scambia il codice di GitHub con il nome dell'account. Il token di GitHub non si tiene. */
async function utenteGitHub(env: Env, origine: string, code: string, verifier: string): Promise<UtenteGitHub> {
  const r = await fetch('https://github.com/login/oauth/access_token', {
    method: 'POST',
    headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
    body: JSON.stringify({
      client_id: env.GITHUB_CLIENT_ID,
      client_secret: env.GITHUB_CLIENT_SECRET,
      code,
      redirect_uri: `${origine}/callback`,
      code_verifier: verifier,
    }),
  })
  const t = (await r.json().catch(() => ({}))) as { access_token?: string; error?: string }
  // il codice d'errore di GitHub (es. incorrect_client_credentials) dice cosa non va
  if (!t.access_token) throw new ErroreHttp(`GitHub non ha confermato l’accesso (${t.error ?? r.status}): riprova dall’inizio.`, 502)
  const u = await fetch('https://api.github.com/user', {
    headers: { Authorization: `Bearer ${t.access_token}`, Accept: 'application/vnd.github+json', 'User-Agent': 'radici-centralino' },
  })
  const dati = (await u.json().catch(() => ({}))) as { id?: unknown; login?: unknown }
  if (!u.ok || typeof dati.id !== 'number' || typeof dati.login !== 'string') throw new ErroreHttp('GitHub non risponde: riprova tra poco.', 502)
  return { id: dati.id, login: dati.login }
}

// ——— Claude: consenso, poi GitHub ———

async function autorizza(req: Request, env: Env): Promise<Response> {
  const oauth = env.OAUTH_PROVIDER
  const origine = new URL(req.url).origin
  if (req.method === 'POST') {
    const form = await req.formData()
    const handle = String(form.get('handle') ?? '')
    if (form.get('decisione') !== 'si') {
      const no = await oauth.denyConsent(req, handle)
      return new Response(null, { status: 302, headers: no.headers })
    }
    const si = await oauth.approveConsent(req, handle)
    soloClaude(si.request.redirectUri)
    const verifier = casuale()
    const { state, headers } = await oauth.beginUpstream(si.request, { data: { verifier }, headers: si.headers })
    return versoGitHub(env, origine, state, verifier, headers)
  }
  const richiesta = await oauth.parseAuthRequest(req)
  soloClaude(richiesta.redirectUri)
  const d = await oauth.describeConsent(richiesta)
  const consenso = await oauth.beginConsent(richiesta)
  const chi = d.clientDomain
    ? `Pubblicata da <strong>${esc(d.clientDomain)}</strong>.`
    : 'Il nome l’ha scritto l’app stessa e non è verificato.'
  return pagina(
    `Consenti a «${d.clientName}» di lavorare sui tuoi beat?`,
    `<p>Potrà leggere i beat salvati in Radici online e preparare <strong>proposte</strong> di modifica.
Le proposte le controlli tu nell’app: il beat cambia solo se tocchi «Usa questa versione».</p>
<p>${chi} L’accesso va a: <strong>${esc(d.redirectHost)}</strong>.</p>
<p>Dopo il consenso entri con GitHub: solo il tuo account è ammesso.</p>
<form method="post"><input type="hidden" name="handle" value="${esc(consenso.handle)}">
<button class="si" name="decisione" value="si">Consenti ed entra con GitHub</button>
<button class="no" name="decisione" value="no">No, non consento</button></form>`,
    200,
    consenso.headers,
  )
}

async function ritornoClaude(req: Request, env: Env, url: URL): Promise<Response> {
  const { request: originale, data, headers } = await env.OAUTH_PROVIDER.finishUpstream<{ verifier: string }>(req)
  const code = url.searchParams.get('code')
  if (url.searchParams.get('error') || !code) {
    headers.set('Location', authorizationErrorRedirect(originale, 'access_denied'))
    return new Response(null, { status: 302, headers })
  }
  const utente = await utenteGitHub(env, url.origin, code, data.verifier)
  if (!ammesso(utente, env.UTENTE_GITHUB_ID)) return pagina('Accesso negato', `<p>${PRIVATO}</p>`, 403, headers)
  const { redirectTo } = await env.OAUTH_PROVIDER.completeAuthorization({
    request: originale,
    userId: String(utente.id),
    metadata: { login: utente.login },
    scope: originale.scope,
    props: { login: utente.login },
  })
  headers.set('Location', redirectTo)
  return new Response(null, { status: 302, headers })
}

// ——— App: codice mostrato in Radici, poi GitHub ———

async function collega(req: Request, env: Env, m: Magazzino, url: URL): Promise<Response> {
  if (req.method === 'POST') {
    const form = await req.formData()
    const modulo = String(form.get('modulo') ?? '')
    // il modulo deve venire da questa pagina, in questo browser (un altro sito non ha il cookie)
    if (!modulo || modulo !== leggiCookie(req, COOKIE_MODULO)) {
      return pagina('Pagina scaduta', '<p>Torna in Radici e tocca di nuovo «Apri la pagina di accesso».</p>', 400)
    }
    const { stato, verifier } = await iniziaAccessoApp(m, String(form.get('codice') ?? ''))
    const headers = new Headers()
    headers.append('Set-Cookie', cookie(COOKIE_STATO, stato))
    headers.append('Set-Cookie', cookie(COOKIE_MODULO, '', 0))
    return versoGitHub(env, url.origin, stato, verifier, headers)
  }
  const codice = (url.searchParams.get('codice') ?? '').trim().toUpperCase()
  if (!CODICE.test(codice)) {
    return pagina('Collega Radici', '<p>Apri questa pagina dal tasto «Apri la pagina di accesso» nella finestra «Radici online» dell’app.</p>', 400)
  }
  const modulo = casuale()
  const headers = new Headers({ 'Set-Cookie': cookie(COOKIE_MODULO, modulo) })
  return pagina(
    'Collega Radici',
    `<p>Codice del collegamento:<span class="codice">${esc(codice)}</span></p>
<p class="avviso">Continua solo se è lo stesso codice che vedi adesso in Radici. Se non hai toccato «Collega» tu, chiudi questa pagina.</p>
<p>Poi entri con GitHub: solo il tuo account è ammesso.</p>
<form method="post"><input type="hidden" name="codice" value="${esc(codice)}"><input type="hidden" name="modulo" value="${esc(modulo)}">
<button class="si">Sì, è lo stesso: entra con GitHub</button></form>`,
    200,
    headers,
  )
}

async function ritornoApp(req: Request, env: Env, m: Magazzino, url: URL, stato: string): Promise<Response> {
  const headers = new Headers({ 'Set-Cookie': cookie(COOKIE_STATO, '', 0) })
  if (leggiCookie(req, COOKIE_STATO) !== stato) {
    return pagina('Collegamento non riuscito', '<p>Apri la pagina di accesso e GitHub nello stesso browser. Torna in Radici e tocca di nuovo «Collega».</p>', 400, headers)
  }
  const a = await m.abbinamentoPerStato(stato)
  const code = url.searchParams.get('code')
  if (!a?.verifier || !code || url.searchParams.get('error')) {
    return pagina('Collegamento annullato', '<p>Torna in Radici e tocca di nuovo «Collega».</p>', 400, headers)
  }
  const utente = await utenteGitHub(env, url.origin, code, a.verifier)
  await concludiAccessoApp(m, stato, utente, env.UTENTE_GITHUB_ID)
  return pagina('Radici è collegata', `<p>Entrato come <strong>${esc(utente.login)}</strong>.</p><p>Torna nell’app: se ne accorge da sola in pochi secondi. Questa pagina si può chiudere.</p>`, 200, headers)
}

/** Tutto quello che non è /mcp e non è il login di Claude (token, registrazione) gestito dalla libreria */
export async function gestisciPagine(req: Request, env: Env, m: Magazzino): Promise<Response | null> {
  const url = new URL(req.url)
  try {
    if (url.pathname === '/authorize') return await autorizza(req, env)
    if (url.pathname === '/collega') return await collega(req, env, m, url)
    if (url.pathname === '/callback') {
      const stato = url.searchParams.get('state') ?? ''
      return await (stato.startsWith(PREFISSO_APP) ? ritornoApp(req, env, m, url, stato) : ritornoClaude(req, env, url))
    }
    return null
  } catch (error) {
    if (error instanceof AuthorizationError && error.redirectTo) return Response.redirect(error.redirectTo, 302)
    if (error instanceof AuthorizationError || error instanceof CimdFetchError) {
      return pagina('Accesso non riuscito', '<p>La pagina è scaduta, è già stata usata o è stata aperta in un altro browser. Torna in Claude e riprova a collegare Radici.</p>', 400)
    }
    if (error instanceof ErroreHttp) return pagina('Collegamento non riuscito', `<p>${esc(error.message)}</p>`, error.status)
    throw error
  }
}
