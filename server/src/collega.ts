// Collegare l'app al centralino con un codice: sull'iPhone l'app sulla Home e Safari hanno memorie separate,
// quindi il login con GitHub si fa in Safari e l'app ritira il suo token con il codice e un segreto che solo lei conosce.

export interface Abbinamento {
  codice: string
  segretoHash: string
  scade: number
  stato: string | null
  verifier: string | null
  utente: string | null
}

export interface MagazzinoAccesso {
  creaAbbinamento(a: Abbinamento): Promise<void>
  abbinamento(codice: string): Promise<Abbinamento | null>
  abbinamentoPerStato(stato: string): Promise<Abbinamento | null>
  aggiornaAbbinamento(codice: string, campi: Partial<Pick<Abbinamento, 'stato' | 'verifier' | 'utente'>>): Promise<void>
  togliAbbinamento(codice: string): Promise<void>
  /** toglie gli scaduti e dice quanti ne restano */
  pulisciAbbinamenti(ora: number): Promise<number>
  creaSessione(hash: string, utente: string, ora: number): Promise<void>
  sessione(hash: string): Promise<string | null>
  togliSessione(hash: string): Promise<void>
}

export const DURATA_CODICE = 10 * 60 * 1000
const ABBINAMENTI_MAX = 20
// lettere e cifre che non si confondono (niente O/0, I/1)
const LETTERE = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
/** Lo state di GitHub per il collegamento dell'app: quello del login di Claude è base64url, senza punti */
export const PREFISSO_APP = 'app.'

/** Un errore da mostrare all'utente, con il suo codice HTTP */
export class ErroreHttp extends Error {
  status: number
  constructor(message: string, status: number) {
    super(message)
    this.status = status
  }
}

export const casuale = (byte = 32) => btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(byte)))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')

export async function impronta(testo: string): Promise<string> {
  const h = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(testo))
  return [...new Uint8Array(h)].map((b) => b.toString(16).padStart(2, '0')).join('')
}

function nuovoCodice(): string {
  const v = crypto.getRandomValues(new Uint8Array(8))
  const c = [...v].map((b) => LETTERE[b % LETTERE.length]).join('')
  return `${c.slice(0, 4)}-${c.slice(4)}`
}

/** L'app chiede un codice: lo mostra all'utente e tiene il segreto per ritirare il token */
export async function creaAbbinamento(m: MagazzinoAccesso, ora = Date.now()) {
  if ((await m.pulisciAbbinamenti(ora)) >= ABBINAMENTI_MAX) throw new ErroreHttp('Troppi collegamenti in corso: riprova tra qualche minuto.', 429)
  const codice = nuovoCodice()
  const segreto = casuale()
  await m.creaAbbinamento({ codice, segretoHash: await impronta(segreto), scade: ora + DURATA_CODICE, stato: null, verifier: null, utente: null })
  return { codice, segreto }
}

async function valido(m: MagazzinoAccesso, codice: string, ora: number): Promise<Abbinamento> {
  const a = await m.abbinamento(codice.trim().toUpperCase())
  if (!a || a.scade < ora) throw new ErroreHttp('Codice scaduto o sbagliato: torna in Radici e tocca di nuovo Collega.', 410)
  return a
}

/** La pagina di accesso: prepara lo state e il verifier PKCE per GitHub */
export async function iniziaAccessoApp(m: MagazzinoAccesso, codice: string, ora = Date.now()) {
  const a = await valido(m, codice, ora)
  if (a.utente) throw new ErroreHttp('Questo codice è già stato usato: in Radici tocca di nuovo Collega.', 410)
  const stato = PREFISSO_APP + casuale()
  const verifier = casuale()
  await m.aggiornaAbbinamento(a.codice, { stato, verifier })
  return { codice: a.codice, stato, verifier }
}

export interface UtenteGitHub {
  id: number
  login: string
}

export const PRIVATO = 'Questo centralino è privato: il tuo account GitHub non è ammesso.'

/** Si confronta il numero dell'account, che non cambia: il nome GitHub si può cambiare e poi riusare da altri */
export const ammesso = (u: UtenteGitHub, idAmmesso: string) => String(u.id) === idAmmesso.trim()

/** Chiunque può registrare un'app che si chiama "Claude": l'accesso torna solo a Claude vero (claude.ai o claude.com) */
export function soloClaude(redirectUri: string) {
  const u = new URL(redirectUri)
  if (u.protocol !== 'https:' || (u.hostname !== 'claude.ai' && u.hostname !== 'claude.com')) {
    throw new ErroreHttp('Questo centralino accetta solo Claude (claude.ai).', 403)
  }
}

/** Ritorno da GitHub: solo l'utente ammesso approva il codice */
export async function concludiAccessoApp(m: MagazzinoAccesso, stato: string, utente: UtenteGitHub, idAmmesso: string, ora = Date.now()) {
  const a = await m.abbinamentoPerStato(stato)
  if (!a || a.scade < ora || a.utente) throw new ErroreHttp('Collegamento scaduto: torna in Radici e tocca di nuovo Collega.', 410)
  if (!ammesso(utente, idAmmesso)) {
    await m.togliAbbinamento(a.codice)
    throw new ErroreHttp(PRIVATO, 403)
  }
  await m.aggiornaAbbinamento(a.codice, { utente: utente.login, stato: null, verifier: null })
}

/** L'app chiede se il codice è stato approvato; se sì riceve il token, una volta sola */
export async function attendiAbbinamento(m: MagazzinoAccesso, codice: string, segreto: string, ora = Date.now()) {
  const a = await valido(m, codice, ora)
  if (a.segretoHash !== (await impronta(segreto))) throw new ErroreHttp('Collegamento non valido.', 403)
  if (!a.utente) return { pronto: false as const }
  const token = casuale()
  await m.creaSessione(await impronta(token), a.utente, ora)
  await m.togliAbbinamento(a.codice)
  return { pronto: true as const, token, utente: a.utente }
}

export async function utenteDelToken(m: MagazzinoAccesso, token: string | null): Promise<string | null> {
  return token ? m.sessione(await impronta(token)) : null
}
