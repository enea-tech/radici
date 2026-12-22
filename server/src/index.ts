// Il centralino di Radici su Cloudflare: Claude entra da /mcp (login OAuth), l'app da /api.
import OAuthProvider, { type OAuthHelpers } from '@cloudflare/workers-oauth-provider'
import { createMcpHandler } from 'agents/mcp/server'
import { gestisciPagine } from './accesso'
import { gestisciApi } from './api'
import { magazzinoD1 } from './magazzino'
import { nuovoServer } from './strumenti'

export interface Env {
  DB: D1Database
  OAUTH_KV: KVNamespace
  OAUTH_PROVIDER: OAuthHelpers
  GITHUB_CLIENT_ID: string
  GITHUB_CLIENT_SECRET: string
  /** il numero dell'account GitHub ammesso (enea-tech) */
  UTENTE_GITHUB_ID: string
  /** l'indirizzo pubblico di /mcp, per esempio https://radici.nome.workers.dev/mcp */
  MCP_RESOURCE: string
}

// la risorsa (l'indirizzo di /mcp) arriva da env: il provider nasce alla prima richiesta
let provider: OAuthProvider<Env> | undefined

export default {
  fetch(req, env, ctx) {
    provider ??= new OAuthProvider<Env>({
      apiRoute: '/mcp',
      apiHandler: { fetch: (r, e, c) => createMcpHandler(() => nuovoServer(magazzinoD1(e.DB)), { route: '/mcp' })(r, e, c) },
      defaultHandler: {
        async fetch(r, e) {
          const m = magazzinoD1(e.DB)
          if (new URL(r.url).pathname.startsWith('/api/')) return gestisciApi(r, m)
          return (await gestisciPagine(r, e, m)) ?? new Response('Radici: il centralino per Claude.', { status: 404 })
        },
      },
      authorizeEndpoint: '/authorize',
      tokenEndpoint: '/token',
      clientRegistrationEndpoint: '/register',
      resourceMetadata: { resource: env.MCP_RESOURCE, resource_name: 'Radici' },
    })
    return provider.fetch(req, env, ctx)
  },
} satisfies ExportedHandler<Env>
