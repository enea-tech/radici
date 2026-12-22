import { readFile } from 'node:fs/promises'
import { expect, test, type Page } from '@playwright/test'

const haAudioWeb = (page: Page) =>
  page.evaluate(() => 'AudioContext' in window || 'webkitAudioContext' in window)

/** Il pulsante di uno step, es. step(page, 'Kick', 1); trova anche quelli dell'altra pagina */
const step = (page: Page, traccia: string, numero: number) =>
  page.getByRole('button', { name: new RegExp(`^${traccia}, step ${numero}(,|$)`), includeHidden: true })

/** Apre l'app e aspetta che sia disegnata: prima legge il lavoro in corso dal magazzino del browser */
async function apri(page: Page) {
  await page.goto('./')
  await page.locator('.app').waitFor()
}

const groove = (page: Page) => page.getByRole('combobox', { name: 'Groove pronto' })
const velocita = (page: Page) => page.locator('.campo__valore').first()

function raccogliErrori(page: Page) {
  const errori: string[] = []
  page.on('pageerror', (e) => errori.push(e.message))
  page.on('console', (m) => {
    if (m.type() === 'error') errori.push(m.text())
  })
  return errori
}

// Il selettore di file di Chrome e il pannello Condividi sono finestre del sistema che i test non possono toccare:
// qui si usa il download normale, la stessa strada dei browser che non hanno quelle finestre.
test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(window, 'showSaveFilePicker', { value: undefined })
    Object.defineProperty(Navigator.prototype, 'canShare', { value: undefined })
    // l'invito al giro guidato coprirebbe la pagina: lo prova solo il suo test
    localStorage.setItem('radici-tour', 'visto')
  })
})

const barraBeat = (page: Page) => page.getByRole('button', { name: /Apri I miei beat$/ })
const apriFile = async (page: Page) => {
  await page.getByRole('button', { name: 'File', exact: true }).click()
  return page.getByRole('dialog', { name: 'File' })
}
const vediMixer = async (page: Page) => {
  const vista = page.getByRole('button', { name: 'Mixer', exact: true })
  if (await vista.isVisible()) await vista.click()
}

const vista = (page: Page, nome: string) => page.getByRole('button', { name: nome, exact: true }).click()
/** Una casella del piano roll, es. cella(page, 'La 1', 1); trova anche quelle dell'altra pagina */
const cella = (page: Page, nota: string, numero: number) =>
  page.getByRole('button', { name: new RegExp(`^${nota}, step ${numero}(,|$)`), includeHidden: true })
const casella = (page: Page, battuta: number, meta: 'prima' | 'seconda') =>
  page.getByRole('button', { name: new RegExp(`^Battuta ${battuta}, ${meta} metà: `) })
async function riddimRoots(page: Page) {
  await vista(page, 'Accordi')
  await page.getByRole('button', { name: /^Roots/ }).click()
  await vista(page, 'Basso')
  await page.getByRole('button', { name: 'Basso dagli accordi' }).click()
}

const MISURE = {
  iphoneVerticale: { width: 393, height: 852 },
  iphoneOrizzontale: { width: 852, height: 393 },
  computer: { width: 1280, height: 720 },
}

test('Play fa partire il beat e lo step acceso avanza', async ({ page }) => {
  const errori = raccogliErrori(page)
  await apri(page)
  test.skip(!(await haAudioWeb(page)), "Questo browser di prova non ha l'audio web (WebKit su Windows)")
  await expect(page).toHaveTitle('Radici')

  await page.getByRole('button', { name: 'Play' }).click()
  await expect(page.getByRole('button', { name: 'Stop' })).toBeVisible()

  const stepCheSuona = async () =>
    (await page.locator('.step[data-ora]').first().getAttribute('aria-label'))?.split(', ')[1] ?? null
  await expect.poll(stepCheSuona).not.toBeNull()
  const primo = await stepCheSuona()
  await expect.poll(stepCheSuona).not.toBe(primo)

  await page.getByRole('button', { name: 'Stop' }).click()
  await expect(page.locator('.step[data-ora]')).toHaveCount(0)
  expect(errori).toEqual([])
})

test('senza audio web lo dice chiaramente', async ({ page }) => {
  await apri(page)
  test.skip(await haAudioWeb(page), "Questo browser ha l'audio web")
  await expect(page.getByRole('status').filter({ hasText: 'non può suonare' })).toBeVisible()
})

test('un tocco accende lo step, la pressione lunga sceglie forza e raffica', async ({ page }) => {
  await apri(page)
  const clap = step(page, 'Clap', 1)
  await expect(clap).toHaveAttribute('aria-pressed', 'false')
  await clap.click()
  await expect(clap).toHaveAttribute('aria-pressed', 'true')
  await expect(clap).toHaveAccessibleName('Clap, step 1, forte')

  // pressione lunga: il menu si apre e il tocco finale non spegne lo step
  const box = (await clap.boundingBox())!
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2)
  await page.mouse.down()
  await page.waitForTimeout(700)
  await page.mouse.up()
  const menu = page.getByRole('dialog', { name: 'Clap, step 1' })
  await expect(menu).toBeVisible()
  await menu.getByRole('button', { name: 'piano' }).click()
  await menu.getByRole('button', { name: '4 colpi' }).click()
  await menu.getByRole('button', { name: 'Fatto' }).click()
  await expect(menu).toBeHidden()
  await expect(clap).toHaveAccessibleName('Clap, step 1, piano, raffica 4')

  // tasto destro: stesso menu; Esc lo chiude
  await step(page, 'Rimshot', 2).click({ button: 'right' })
  await expect(page.getByRole('dialog', { name: 'Rimshot, step 2' })).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(page.getByRole('dialog')).toBeHidden()
  await expect(step(page, 'Rimshot', 2)).toHaveAttribute('aria-pressed', 'false')
})

test('il tasto "Scegli forza e raffica" apre il menu con un tocco semplice', async ({ page }) => {
  await apri(page)
  const modo = page.getByRole('button', { name: 'Scegli forza e raffica' })
  await modo.click()
  await expect(modo).toHaveAttribute('aria-pressed', 'true')

  await step(page, 'Kick', 1).click()
  const menu = page.getByRole('dialog', { name: 'Kick, step 1' })
  await menu.getByRole('button', { name: 'medio' }).click()
  await menu.getByRole('button', { name: 'Fatto' }).click()
  await expect(step(page, 'Kick', 1)).toHaveAccessibleName('Kick, step 1, medio')

  // spento il tasto, il tocco torna ad accendere e spegnere
  await modo.click()
  await step(page, 'Kick', 1).click()
  await expect(step(page, 'Kick', 1)).toHaveAttribute('aria-pressed', 'false')
  await expect(page.getByRole('dialog')).toBeHidden()
})

test('i groove pronti cambiano ritmo e BPM, e chiedono prima di buttare le modifiche', async ({ page }) => {
  await apri(page)
  await expect(velocita(page)).toHaveText('90 BPM')
  await groove(page).selectOption('one-drop')
  await expect(velocita(page)).toHaveText('75 BPM')
  await expect(step(page, 'Kick', 9)).toHaveAttribute('aria-pressed', 'true')
  await expect(step(page, 'Kick', 1)).toHaveAttribute('aria-pressed', 'false')

  await page.getByRole('button', { name: 'Più veloce' }).click()
  await expect(velocita(page)).toHaveText('76 BPM')

  // il beat è stato cambiato: se dico di no, resta tutto com'era
  page.once('dialog', (d) => void d.dismiss())
  await groove(page).selectOption('trap')
  await expect(velocita(page)).toHaveText('76 BPM')
  await expect(groove(page)).toHaveValue('one-drop')

  page.once('dialog', (d) => void d.accept())
  await groove(page).selectOption('trap')
  await expect(velocita(page)).toHaveText('140 BPM')
})

test('mute e solo dal mixer', async ({ page }) => {
  await apri(page)
  await vediMixer(page)

  await page.getByRole('button', { name: 'Muto: Kick' }).click()
  await page.getByRole('button', { name: 'Solo: Snare' }).click()
  await expect(page.getByRole('button', { name: 'Muto: Kick' })).toHaveAttribute('aria-pressed', 'true')

  const vistaGriglia = page.getByRole('button', { name: 'Batteria', exact: true })
  if (await vistaGriglia.isVisible()) await vistaGriglia.click()
  await expect(page.locator('.riga[data-stato="muto"]')).toContainText('Kick')
  await expect(page.locator('.riga[data-stato="solo"]')).toContainText('Snare')
  await expect(page.locator('.riga[data-stato="zitto"]')).toHaveCount(6)
})

test('iPhone in verticale: due pagine da 8 step', async ({ page }) => {
  await page.setViewportSize(MISURE.iphoneVerticale)
  await apri(page)
  await expect(page.locator('.riga').first().locator('.step:visible')).toHaveCount(8)
  await expect(step(page, 'Kick', 1)).toBeVisible()

  await page.getByRole('button', { name: '9-16' }).click()
  await expect(step(page, 'Kick', 9)).toBeVisible()
  await expect(step(page, 'Kick', 1)).toBeHidden()
  await expect(page.getByRole('button', { name: /^Segui/ })).toHaveAttribute('aria-pressed', 'false')
})

test('in orizzontale e sul computer si vedono tutti e 16 gli step', async ({ page }) => {
  for (const misura of [MISURE.iphoneOrizzontale, MISURE.computer]) {
    await page.setViewportSize(misura)
    await apri(page)
    await expect(page.locator('.riga').first().locator('.step:visible')).toHaveCount(16)
  }
})

test('ogni comando visibile è grande almeno 44 px', async ({ page }) => {
  test.slow() // passa da quasi tutte le finestre: su WebKit supera i 30 s
  const controlla = async (dove: string) => {
    const misure = await page
      .locator('button:visible, select:visible, input:visible')
      .evaluateAll((els) =>
        els.map((e) => {
          const r = e.getBoundingClientRect()
          return { nome: e.getAttribute('aria-label') ?? e.textContent, w: Math.round(r.width), h: Math.round(r.height) }
        }),
      )
    expect(misure.length).toBeGreaterThan(5)
    expect(misure.filter((m) => m.w < 44 || m.h < 44), dove).toEqual([])
  }

  for (const [nome, misura] of Object.entries(MISURE)) {
    await page.setViewportSize(misura)
    await apri(page)
    await controlla(nome)
  }
  // anche il mixer e il menu dello step su iPhone
  await page.setViewportSize(MISURE.iphoneVerticale)
  await apri(page)
  await page.getByRole('button', { name: 'Mixer', exact: true }).click()
  await controlla('mixer su iPhone')
  await page.getByRole('button', { name: 'Batteria', exact: true }).click()
  await step(page, 'Kick', 1).click({ button: 'right' })
  await controlla('menu dello step su iPhone')
  // la scheda Suono, con le manopole e le regolazioni avanzate
  await page.getByRole('button', { name: 'Suono di Kick…' }).click()
  await page.getByRole('dialog', { name: 'Suono di Kick' }).getByRole('button', { name: 'Avanzate' }).click()
  await controlla('scheda Suono su iPhone')
  const manopole = await page.locator('[role=slider]:visible').evaluateAll((els) =>
    els.map((e) => [e.getAttribute('aria-label'), Math.round(e.getBoundingClientRect().width), Math.round(e.getBoundingClientRect().height)]),
  )
  expect(manopole).toHaveLength(14)
  expect(manopole.filter(([, w, h]) => Number(w) < 44 || Number(h) < 44)).toEqual([])
  await page.keyboard.press('Escape')
  await apriFile(page)
  await controlla('menu File su iPhone')
  // Fase 7: le finestre per lavorare con Claude
  await page.getByRole('button', { name: 'Manda a Claude…' }).click()
  await controlla('Manda a Claude su iPhone')
  await page.keyboard.press('Escape')
  await (await apriFile(page)).getByRole('button', { name: 'Importa da Claude…' }).click()
  await page.getByRole('textbox', { name: 'La risposta di Claude' }).fill('bpm: 95')
  await page.getByRole('button', { name: 'Controlla' }).click()
  await controlla('Importa da Claude su iPhone')
  await page.keyboard.press('Escape')
  // Fase 8: la finestra di Radici online
  await (await apriFile(page)).getByRole('button', { name: 'Radici online…' }).click()
  await controlla('Radici online su iPhone')
  await page.keyboard.press('Escape')
  // basso e accordi, con le loro finestre
  await page.getByRole('button', { name: 'Accordi', exact: true }).click()
  await page.getByRole('button', { name: /^Roots/ }).click()
  await controlla('accordi su iPhone')
  await casella(page, 1, 'prima').click()
  await controlla('scelta accordo su iPhone')
  await page.keyboard.press('Escape')
  await page.getByRole('button', { name: 'Basso', exact: true }).click()
  await page.getByRole('button', { name: 'Basso dagli accordi' }).click()
  await controlla('basso su iPhone')
  await cella(page, 'La 1', 1).click({ button: 'right' })
  await controlla('menu della nota su iPhone')
  await page.keyboard.press('Escape')
  // la melodia con la tastiera aperta, a scala e a pianoforte
  await vista(page, 'Melodia')
  const melodia = page.locator('.pannello-melodia')
  await melodia.getByRole('button', { name: 'Tastiera', exact: true }).click()
  await controlla('tastiera a scala su iPhone')
  await melodia.getByRole('button', { name: 'Blocco scala' }).click()
  await controlla('tastiera a pianoforte su iPhone')
  // la vista Dub, con i pad e le scelte dell'eco
  await vista(page, 'Dub')
  await controlla('vista Dub su iPhone')
  // Fase 5: il sampler e la finestra Canzone
  await vista(page, 'Sampler')
  await controlla('vista Sampler su iPhone')
  await page.getByRole('button', { name: 'Canzone', exact: true }).click()
  await page.getByRole('dialog', { name: 'Canzone' }).getByRole('button', { name: 'Blocco 1: pattern A' }).click()
  await controlla('finestra Canzone su iPhone')
  // Fase 6: la finestra Impara (scheda, lezione, idee) e il giro guidato
  await page.keyboard.press('Escape')
  await page.keyboard.press('Escape')
  await page.getByRole('button', { name: /^Impara: spiega la vista/ }).click()
  const impara = page.getByRole('dialog', { name: 'Impara' })
  await controlla('scheda di Impara su iPhone')
  await impara.getByRole('button', { name: 'Lezioni', exact: true }).click()
  await impara.getByRole('button', { name: /^Velocità: i BPM/ }).click()
  await controlla('lezione su iPhone')
  await impara.getByRole('button', { name: 'Idee', exact: true }).click()
  await controlla('idee su iPhone')
  await impara.getByRole('button', { name: 'Guida', exact: true }).click()
  await impara.getByRole('button', { name: /^Fai il giro guidato/ }).click()
  await controlla('giro guidato su iPhone')
})

test('la pagina Crediti nomina la fonte dei campioni', async ({ page }) => {
  await apri(page)
  await page.getByRole('button', { name: 'Crediti' }).click()
  const crediti = page.getByRole('dialog', { name: 'Crediti' })
  await expect(crediti).toContainText('Michael Fischer')
  await expect(crediti.getByRole('link', { name: 'smpldsnds/drum-machines' })).toHaveAttribute(
    'href',
    'https://github.com/smpldsnds/drum-machines',
  )
  await crediti.getByRole('button', { name: 'Chiudi' }).click()
  await expect(crediti).toBeHidden()
})

test('è installabile: manifest, icone e campioni raggiungibili', async ({ page, request }) => {
  await apri(page)
  const href = await page.locator('link[rel="manifest"]').getAttribute('href')
  const manifest = await (await request.get(href!)).json()
  expect(manifest.name).toBe('Radici')
  expect(manifest.display).toBe('standalone')

  const apple = await page.locator('link[rel="apple-touch-icon"]').getAttribute('href')
  expect((await request.get(apple!)).ok()).toBe(true)
  expect((await request.get('samples/tr808/bd2550.m4a')).ok()).toBe(true)
})

/* ---------- Fase 2: salvataggio, file, audio, suoni ---------- */

async function salvaConNome(page: Page, nome: string) {
  await page.getByRole('button', { name: 'Salva', exact: true }).click()
  const foglio = page.getByRole('dialog', { name: 'Salva il beat' })
  await foglio.getByRole('textbox', { name: 'Nome del beat' }).fill(nome)
  await foglio.getByRole('textbox', { name: 'Nome del beat' }).press('Enter')
  await expect(barraBeat(page)).toHaveAccessibleName(`${nome}, salvato. Apri I miei beat`)
}

test('salva con un nome, ricarica e ritrova il beat', async ({ page }) => {
  const errori = raccogliErrori(page)
  await apri(page)
  await expect(barraBeat(page)).toHaveAccessibleName(/, nuovo\. Apri I miei beat$/)
  await salvaConNome(page, 'Sole di Lecce')

  await step(page, 'Clap', 3).click()
  await expect(barraBeat(page)).toHaveAccessibleName('Sole di Lecce, non salvato. Apri I miei beat')
  await page.waitForTimeout(800) // il lavoro in corso si salva da solo dopo 0,4 s
  await page.reload()

  // ritorna il lavoro in corso, con la modifica non ancora salvata
  await expect(barraBeat(page)).toHaveAccessibleName('Sole di Lecce, non salvato. Apri I miei beat')
  await expect(step(page, 'Clap', 3)).toHaveAttribute('aria-pressed', 'true')

  await page.keyboard.press(process.platform === 'darwin' ? 'Meta+s' : 'Control+s')
  await expect(page.locator('.avviso')).toHaveText('Salvato')
  await barraBeat(page).click()
  const lista = page.getByRole('dialog', { name: 'I miei beat' })
  await expect(lista.getByRole('listitem')).toHaveCount(1)
  await expect(lista.getByRole('listitem')).toContainText('Sole di Lecce')
  expect(errori).toEqual([])
})

test('I miei beat: rinomina, duplica ed elimina con conferma', async ({ page }) => {
  await apri(page)
  await salvaConNome(page, 'Uno')
  await barraBeat(page).click()
  const lista = page.getByRole('dialog', { name: 'I miei beat' })

  await lista.getByRole('button', { name: 'Altre azioni per Uno', exact: true }).click()
  await lista.getByRole('button', { name: 'Rinomina' }).click()
  await lista.getByRole('textbox', { name: 'Nuovo nome' }).fill('Due')
  await lista.getByRole('button', { name: 'Rinomina' }).click()
  await expect(lista.getByRole('listitem')).toContainText('Due')
  await expect(barraBeat(page)).toHaveAccessibleName('Due, salvato. Apri I miei beat') // era il beat aperto

  await lista.getByRole('button', { name: 'Altre azioni per Due', exact: true }).click()
  await lista.getByRole('button', { name: 'Duplica' }).click()
  await expect(lista.getByRole('listitem')).toHaveCount(2)
  // il tasto Duplica sparisce: il fuoco torna su ⋯ della stessa riga, non si perde
  await expect(lista.getByRole('button', { name: 'Altre azioni per Due', exact: true })).toBeFocused()

  await lista.getByRole('button', { name: 'Altre azioni per Due (copia)' }).click()
  await lista.getByRole('button', { name: 'Elimina' }).click()
  await expect(lista).toContainText('Dall’app non si può recuperare')
  await lista.getByRole('button', { name: 'Annulla' }).click()
  await expect(lista.getByRole('listitem')).toHaveCount(2)

  await lista.getByRole('button', { name: 'Altre azioni per Due (copia)' }).click()
  await lista.getByRole('button', { name: 'Elimina' }).click()
  await lista.getByRole('button', { name: 'Elimina' }).click()
  await expect(lista.getByRole('listitem')).toHaveCount(1)
  await expect(lista.getByRole('listitem')).toContainText('Due')
})

test('scarica il file del progetto e lo riapre; un file rotto viene rifiutato', async ({ page }) => {
  await apri(page)
  await salvaConNome(page, 'Viaggio')

  const download = page.waitForEvent('download')
  await (await apriFile(page)).getByRole('button', { name: 'Scarica il file del progetto' }).click()
  const file = await download
  expect(file.suggestedFilename()).toBe('Viaggio.json')
  const percorso = await file.path()
  expect(JSON.parse(await readFile(percorso, 'utf8'))).toMatchObject({ schemaVersion: 7, name: 'Viaggio', bpm: 90 })

  await (await apriFile(page)).getByRole('button', { name: 'Nuovo beat' }).click()
  await expect(step(page, 'Kick', 1)).toHaveAttribute('aria-pressed', 'false')

  let scelta = page.waitForEvent('filechooser')
  await (await apriFile(page)).getByRole('button', { name: 'Apri un file…' }).click()
  await (await scelta).setFiles(percorso)
  await expect(barraBeat(page)).toHaveAccessibleName('Viaggio, non salvato. Apri I miei beat')
  await expect(step(page, 'Kick', 1)).toHaveAttribute('aria-pressed', 'true')

  scelta = page.waitForEvent('filechooser')
  await (await apriFile(page)).getByRole('button', { name: 'Apri un file…' }).click()
  await (await scelta).setFiles({ name: 'rotto.json', mimeType: 'application/json', buffer: Buffer.from('{"ciao": 1}') })
  await expect(page.locator('.avviso')).toHaveText('Questo file non è un beat di Radici.')
  await expect(barraBeat(page)).toHaveAccessibleName('Viaggio, non salvato. Apri I miei beat')
})

/** Esporta 1 battuta in WAV e ne legge durata (secondi) e picco (0-32767) */
async function esportaUnaBattuta(page: Page) {
  const foglio = page.getByRole('dialog', { name: 'Esporta audio' })
  await (await apriFile(page)).getByRole('button', { name: 'Esporta audio (WAV)…' }).click()
  await foglio.getByRole('button', { name: '1 battuta' }).click()
  await foglio.getByRole('button', { name: 'Crea il file audio' }).click()
  const salva = foglio.getByRole('button', { name: /^(Salva il file|Condividi o salva)$/ })
  await expect(salva).toBeVisible({ timeout: 20_000 })

  const download = page.waitForEvent('download')
  await salva.click()
  const file = await download
  expect(file.suggestedFilename()).toBe('Il mio beat.wav')
  return leggiWav(await readFile(await file.path()))
}

/** Durata (secondi) e picco (0-32767) di un WAV a 16 bit */
function leggiWav(wav: Buffer) {
  expect(wav.toString('ascii', 0, 4)).toBe('RIFF')
  expect(wav.toString('ascii', 8, 12)).toBe('WAVE')
  const canali = wav.readUInt16LE(22)
  const campioniAlSecondo = wav.readUInt32LE(24)
  const inizio = wav.indexOf('data', 12) + 8
  const byte = wav.readUInt32LE(inizio - 4)
  let picco = 0
  for (let i = inizio; i < inizio + byte; i += 2) picco = Math.max(picco, Math.abs(wav.readInt16LE(i)))
  return { secondi: byte / (canali * 2 * campioniAlSecondo), picco }
}

test('esporta un WAV vero, non silenzioso e lungo quanto deve', async ({ page }) => {
  const errori = raccogliErrori(page)
  await apri(page)
  test.skip(!(await haAudioWeb(page)), "Questo browser di prova non ha l'audio web (WebKit su Windows)")

  const { secondi, picco } = await esportaUnaBattuta(page)
  // 1 battuta a 90 BPM = 16 sedicesimi da 1/6 di secondo, più 2 secondi di coda
  expect(secondi).toBeCloseTo(16 / 6 + 2, 1)
  expect(picco).toBeGreaterThan(3000) // c'è suono vero
  expect(picco).toBeLessThan(32767) // e il limiter non lo fa gracchiare
  expect(errori).toEqual([])
})

test('la scheda Suono: manopole con trascinamento, tastiera, −/+ e Ripristina', async ({ page }) => {
  await apri(page)
  await vediMixer(page)
  await page.getByRole('button', { name: /^Suono di Kick:/ }).click()
  const scheda = page.getByRole('dialog', { name: 'Suono di Kick' })
  const intonazione = scheda.getByRole('slider', { name: 'Intonazione', exact: true })
  await expect(intonazione).toHaveAttribute('aria-valuenow', '0')

  await intonazione.focus()
  await page.keyboard.press('ArrowUp')
  await page.keyboard.press('ArrowUp')
  await expect(intonazione).toHaveAttribute('aria-valuenow', '2')
  await expect(intonazione).toHaveAttribute('aria-valuetext', '+2 semitoni')

  // trascinare in su di metà corsa (90 px) alza di 12: il massimo
  const box = (await intonazione.boundingBox())!
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2)
  await page.mouse.down()
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2 - 60, { steps: 6 })
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2 - 120, { steps: 6 })
  await page.mouse.up()
  await expect(intonazione).toHaveAttribute('aria-valuenow', '12')
  await page.keyboard.press('Backspace') // Canc riporta al valore di partenza, come il doppio tocco
  await expect(intonazione).toHaveAttribute('aria-valuenow', '0')
  await page.keyboard.press('ArrowUp')

  const tono = scheda.getByRole('slider', { name: 'Tono', exact: true })
  const prima = Number(await tono.getAttribute('aria-valuenow'))
  await tono.click()
  await scheda.getByRole('button', { name: 'Meno: Tono' }).click()
  await expect(tono).toHaveAttribute('aria-valuenow', String(prima - 5))

  await expect(intonazione).toHaveAttribute('aria-valuenow', '1')
  await scheda.getByRole('button', { name: /^Ripristina il suono del kit/ }).click()
  await expect(intonazione).toHaveAttribute('aria-valuenow', '0')
  await expect(tono).toHaveAttribute('aria-valuenow', String(prima))
  await scheda.getByRole('button', { name: 'Fatto' }).click()
  await expect(scheda).toBeHidden()
})

test('cambiare kit chiede conferma solo se hai cambiato i suoni a mano', async ({ page }) => {
  await apri(page)
  await vediMixer(page)
  const kit = page.getByRole('combobox', { name: 'Kit' })
  await kit.selectOption('trap') // nessuna modifica a mano: niente domanda
  await expect(kit).toHaveValue('trap')

  await page.getByRole('button', { name: /^Suono di Kick:/ }).click()
  const scheda = page.getByRole('dialog', { name: 'Suono di Kick' })
  await scheda.getByRole('slider', { name: 'Intonazione', exact: true }).focus()
  await page.keyboard.press('ArrowDown')
  await scheda.getByRole('button', { name: 'Fatto' }).click()

  page.once('dialog', (d) => void d.dismiss())
  await kit.selectOption('roots')
  await expect(kit).toHaveValue('trap')
  page.once('dialog', (d) => void d.accept())
  await kit.selectOption('roots')
  await expect(kit).toHaveValue('roots')
})

/* ---------- Fase 3A: basso, accordi, tonalità ---------- */

test("accordi: un giro pronto riempie le caselle, un tocco cambia l'accordo e il ritmo", async ({ page }) => {
  const errori = raccogliErrori(page)
  await apri(page)
  await vista(page, 'Accordi')
  await expect(casella(page, 1, 'prima')).toHaveAccessibleName(/: vuota\./)

  await page.getByRole('button', { name: /^Roots/ }).click()
  await expect(casella(page, 1, 'prima')).toHaveAccessibleName(/: La minore\./)
  await expect(casella(page, 2, 'seconda')).toHaveAccessibleName(/: Re minore\./)
  await expect(page.getByRole('button', { name: '2 battute' })).toHaveAttribute('aria-pressed', 'true')

  await casella(page, 2, 'seconda').click()
  const foglio = page.getByRole('dialog', { name: 'Battuta 2, seconda metà' })
  await foglio.getByRole('button', { name: 'Mi minore', exact: true }).click()
  await foglio.getByRole('button', { name: 'Fatto' }).click()
  await expect(casella(page, 2, 'seconda')).toHaveAccessibleName(/: Mi minore\./)

  await page.getByRole('button', { name: 'Bubble' }).click()
  await expect(page.getByRole('button', { name: 'Bubble' })).toHaveAttribute('aria-pressed', 'true')
  expect(errori).toEqual([])
})

test('basso: metti e togli una nota, basso dagli accordi, la tonalità sposta tutto e resta dopo il salvataggio', async ({
  page,
}) => {
  const errori = raccogliErrori(page)
  await apri(page)
  await vista(page, 'Basso')
  const la = cella(page, 'La 1', 1)
  await la.click()
  await expect(la).toHaveAttribute('aria-pressed', 'true')
  await la.click()
  await expect(la).toHaveAttribute('aria-pressed', 'false')

  await riddimRoots(page)
  await expect(cella(page, 'La 1', 1)).toHaveAccessibleName(/nota forte/)

  // in Do minore tutto sale di 3 semitoni: La → Do, Lam → Dom
  await page.getByRole('combobox', { name: 'Tonalità' }).selectOption('C')
  await expect(cella(page, 'Do 2', 1)).toHaveAccessibleName(/nota forte/)
  await expect(cella(page, 'La 1', 1)).toHaveCount(0)

  await salvaConNome(page, 'Riddim')
  await page.waitForTimeout(800) // il lavoro in corso si salva da solo dopo 0,4 s
  await apri(page)
  await vista(page, 'Basso')
  await expect(cella(page, 'Do 2', 1)).toHaveAccessibleName(/nota forte/)
  await vista(page, 'Accordi')
  await expect(casella(page, 1, 'prima')).toHaveAccessibleName(/: Do minore\./)
  await expect(casella(page, 2, 'prima')).toHaveAccessibleName(/: Fa minore\./)
  expect(errori).toEqual([])
})

test('il WAV contiene anche basso, accordi e melodia', async ({ page }) => {
  test.setTimeout(60_000) // tre export di fila: con gli altri test in parallelo superano i 30 s
  const errori = raccogliErrori(page)
  await apri(page)
  test.skip(!(await haAudioWeb(page)), "Questo browser di prova non ha l'audio web (WebKit su Windows)")
  await riddimRoots(page)
  await vista(page, 'Melodia')
  await cella(page, 'Do 4', 1).click()
  await cella(page, 'Mi 4', 5).click()
  await vediMixer(page)

  // col solo si sente una traccia sola: se il WAV non è muto, quella traccia c'è
  for (const traccia of ['Basso', 'Accordi', 'Melodia']) {
    const solo = page.getByRole('button', { name: `Solo: ${traccia}` })
    await solo.click()
    const { picco } = await esportaUnaBattuta(page)
    expect(picco, traccia).toBeGreaterThan(3000)
    await solo.click()
  }
  expect(errori).toEqual([])
})

const melodia = (page: Page) => page.locator('.pannello-melodia')
const noteMelodia = (page: Page) => melodia(page).locator('.cella[data-parte="inizio"]')

test('melodia: metti e togli una nota, la tastiera segue la scala, la nota resta dopo il ricaricamento', async ({ page }) => {
  const errori = raccogliErrori(page)
  await apri(page)
  await vista(page, 'Melodia')
  await expect(melodia(page).getByRole('heading', { name: 'Melodia' })).toBeVisible()
  const nota = cella(page, 'Do 4', 3)
  await nota.click()
  await expect(nota).toHaveAttribute('aria-pressed', 'true')

  // la tastiera a scala: La minore, 7 note per fila, dalla nota di casa
  await melodia(page).getByRole('button', { name: 'Tastiera', exact: true }).click()
  const tasti = melodia(page).locator('.tastiera .tasto-nota')
  await expect(tasti).toHaveCount(14)
  await expect(melodia(page).getByRole('button', { name: 'La 3, nota di casa' })).toBeVisible()
  await expect(melodia(page).getByRole('button', { name: 'Fa 4', exact: true })).toBeVisible()
  await expect(melodia(page).getByRole('button', { name: 'Fa diesis 4', exact: true })).toHaveCount(0)
  // in La maggiore il Fa diventa Fa diesis; senza blocco scala c'è il pianoforte da 12 tasti
  await page.getByRole('combobox', { name: 'Scala' }).first().selectOption('maggiore')
  await expect(melodia(page).getByRole('button', { name: 'Fa diesis 4', exact: true })).toBeVisible()
  await melodia(page).getByRole('button', { name: 'Blocco scala' }).click()
  await expect(tasti).toHaveCount(12)
  await expect(melodia(page).getByRole('button', { name: 'Ottava +' })).not.toHaveAttribute('aria-disabled', 'true')

  await page.waitForTimeout(800) // il lavoro in corso si salva da solo dopo 0,4 s
  await apri(page)
  await vista(page, 'Melodia')
  // in La maggiore il Do non c'è: la nota scende sul Si (a pari distanza si scende, come nel basso)
  const spostata = cella(page, 'Si 3', 3)
  await expect(spostata).toHaveAccessibleName(/nota forte/)
  await spostata.click()
  await expect(noteMelodia(page)).toHaveCount(0)
  expect(errori).toEqual([])
})

test('Registra: una nota tenuta sulla tastiera finisce nel piano roll', async ({ page }) => {
  const errori = raccogliErrori(page)
  await apri(page)
  test.skip(!(await haAudioWeb(page)), "Questo browser di prova non ha l'audio web (WebKit su Windows)")
  await vista(page, 'Melodia')
  await melodia(page).getByRole('button', { name: 'Tastiera', exact: true }).click()
  const registra = melodia(page).getByRole('button', { name: 'Registra' })
  await registra.click()
  await expect(registra).toHaveAttribute('aria-pressed', 'true')
  await expect(page.getByRole('button', { name: 'Stop' })).toBeVisible() // Registra fa partire il beat

  const tasto = melodia(page).getByRole('button', { name: 'Do 4', exact: true })
  await tasto.hover()
  await page.mouse.down()
  await page.waitForTimeout(500)
  await page.mouse.up()
  await expect(noteMelodia(page)).toHaveCount(1)
  // la durata viene da quanto è stato tenuto: 0,5 s a 90 BPM sono circa 3 sedicesimi
  await expect(melodia(page).locator('.cella[data-parte]')).not.toHaveCount(1)

  await registra.click()
  await expect(registra).toHaveAttribute('aria-pressed', 'false')
  await expect(page.getByRole('button', { name: 'Stop' })).toBeVisible() // il beat continua
  expect(errori).toEqual([])
})

test('tastiera MIDI: si collega, suona e registra nella traccia aperta', async ({ page }) => {
  const errori = raccogliErrori(page)
  // una tastiera MIDI finta: il test le fa premere dei tasti
  await page.addInitScript(() => {
    const input = { name: 'Tastiera finta', onmidimessage: null as null | ((e: { data: Uint8Array }) => void) }
    Object.assign(window, { premiMidi: (bytes: number[]) => input.onmidimessage?.({ data: new Uint8Array(bytes) }) })
    Object.defineProperty(Navigator.prototype, 'requestMIDIAccess', {
      value: async () => ({ inputs: new Map([['1', input]]), onstatechange: null }),
    })
  })
  await apri(page)
  test.skip(!(await haAudioWeb(page)), "Questo browser di prova non ha l'audio web (WebKit su Windows)")
  await vista(page, 'Melodia')
  await melodia(page).getByRole('button', { name: 'Collega tastiera MIDI' }).click()
  await expect(melodia(page).getByText('Tastiera MIDI collegata: Tastiera finta.')).toBeVisible()

  await melodia(page).getByRole('button', { name: 'Tastiera', exact: true }).click()
  await melodia(page).getByRole('button', { name: 'Registra' }).click()
  await expect(page.getByRole('button', { name: 'Stop' })).toBeVisible()
  await page.evaluate(() => (window as unknown as { premiMidi: (b: number[]) => void }).premiMidi([0x90, 72, 100]))
  await page.waitForTimeout(400)
  await page.evaluate(() => (window as unknown as { premiMidi: (b: number[]) => void }).premiMidi([0x80, 72, 0]))
  // il Do5 della tastiera finisce nella melodia, forte; il basso resta vuoto
  await expect(melodia(page).locator('.cella[data-parte="inizio"][aria-label^="Do 5"]')).toHaveCount(1)
  await expect(page.locator('.pannello-basso .cella[data-parte]')).toHaveCount(0)
  expect(errori).toEqual([])
})

const dub = (page: Page) => page.locator('.pannello-dub')

test('vista Dub: il filtro a mano è dal vivo, eco e riverbero restano nel beat', async ({ page }) => {
  const errori = raccogliErrori(page)
  await apri(page)
  await vista(page, 'Dub')
  const filtro = dub(page).getByRole('slider', { name: 'Filtro a mano' })
  await expect(filtro).toHaveAttribute('aria-valuetext', 'spento')
  await filtro.fill('-60')
  await expect(filtro).toHaveAttribute('aria-valuetext', /^sott'acqua/)
  await dub(page).getByRole('button', { name: 'Al centro' }).click()
  await expect(filtro).toHaveAttribute('aria-valuetext', 'spento')
  await filtro.fill('50')
  await expect(filtro).toHaveAttribute('aria-valuetext', /^sottile/)

  await dub(page).getByRole('button', { name: 'Molla', exact: true }).click()
  await dub(page).getByRole('button', { name: 'Terzina', exact: true }).click()
  const ripetizioni = dub(page).getByRole('slider', { name: 'Ripetizioni' })
  await ripetizioni.focus()
  await page.keyboard.press('ArrowUp')
  await expect(ripetizioni).toHaveAttribute('aria-valuenow', '42')
  await page.waitForTimeout(600) // il lavoro in corso si scrive dopo 0,4 s

  await apri(page)
  await vista(page, 'Dub')
  await expect(dub(page).getByRole('button', { name: 'Molla', exact: true })).toHaveAttribute('aria-pressed', 'true')
  await expect(dub(page).getByRole('button', { name: 'Terzina', exact: true })).toHaveAttribute('aria-pressed', 'true')
  // un pad tenuto con la tastiera suona finché tieni il tasto, poi si spegne
  const sirena = dub(page).getByRole('button', { name: 'Sirena', exact: true })
  await sirena.focus()
  await page.keyboard.down(' ')
  await expect(sirena).toHaveAttribute('aria-pressed', 'true')
  await page.keyboard.up(' ')
  await expect(sirena).toHaveAttribute('aria-pressed', 'false')
  await page.keyboard.press('Enter')
  await expect(sirena).toHaveAttribute('aria-pressed', 'false')
  await expect(dub(page).getByRole('slider', { name: 'Ripetizioni' })).toHaveAttribute('aria-valuenow', '42')
  // il filtro a mano è un gesto: dopo il ricaricamento torna al centro
  await expect(dub(page).getByRole('slider', { name: 'Filtro a mano' })).toHaveAttribute('aria-valuetext', 'spento')
  expect(errori).toEqual([])
})

test("l'EQ di una traccia si regola nella scheda Suono e resta salvato", async ({ page }) => {
  await apri(page)
  await vediMixer(page)
  await page.getByRole('button', { name: /^Suono di Kick:/ }).click()
  const bassi = page.getByRole('dialog', { name: 'Suono di Kick' }).getByRole('slider', { name: 'Bassi', exact: true })
  await expect(bassi).toHaveAttribute('aria-valuetext', 'piatto')
  await bassi.focus()
  for (let i = 0; i < 3; i++) await page.keyboard.press('ArrowUp')
  await expect(bassi).toHaveAttribute('aria-valuetext', '+3 dB')
  await page.waitForTimeout(600)

  await apri(page)
  await vediMixer(page)
  await page.getByRole('button', { name: /^Suono di Kick:/ }).click()
  await expect(page.getByRole('dialog', { name: 'Suono di Kick' }).getByRole('slider', { name: 'Bassi', exact: true })).toHaveAttribute(
    'aria-valuenow',
    '3',
  )
})

test('Dub dal vivo: pad, VU e Registra il mix danno un WAV che suona', async ({ page }) => {
  const errori = raccogliErrori(page)
  await apri(page)
  test.skip(!(await haAudioWeb(page)), "Questo browser di prova non ha l'audio web (WebKit su Windows)")
  await vista(page, 'Dub')
  await page.getByRole('button', { name: 'Play' }).click()
  // il VU sale mentre il beat suona
  await expect.poll(() => dub(page).locator('.vu__barra').first().getAttribute('data-db'), { timeout: 5000 }).toMatch(/^-?\d/)
  await expect.poll(async () => Number(await dub(page).locator('.vu__barra').first().getAttribute('data-db'))).toBeGreaterThan(-30)

  const registra = dub(page).getByRole('button', { name: 'Registra il mix' })
  await registra.click()
  await expect(registra).toHaveAttribute('aria-pressed', 'true')
  for (const nome of ["Lancio d'eco", 'Sirena']) {
    const pad = dub(page).getByRole('button', { name: nome })
    await pad.hover()
    await page.mouse.down()
    await expect(pad).toHaveAttribute('aria-pressed', 'true')
    await page.waitForTimeout(400)
    await page.mouse.up()
    await expect(pad).toHaveAttribute('aria-pressed', 'false')
  }
  await dub(page).getByRole('button', { name: 'Colpo di molla' }).click()
  await page.waitForTimeout(500)
  await registra.click()
  await expect(page.getByRole('button', { name: 'Play' })).toBeVisible() // il beat si ferma
  const salva = dub(page).getByRole('button', { name: 'Salva o condividi' })
  await expect(salva).toBeVisible({ timeout: 15_000 })

  const download = page.waitForEvent('download')
  await salva.click()
  const file = await download
  expect(file.suggestedFilename()).toBe('Il mio beat dub.wav')
  const { secondi, picco } = leggiWav(await readFile(await file.path()))
  expect(secondi).toBeGreaterThan(3) // circa 1,5 s di esibizione più 2 s di coda
  expect(picco).toBeGreaterThan(1000)
  await expect(dub(page).getByRole('status').filter({ hasText: 'salvato' })).toBeVisible()
  expect(errori).toEqual([])
})

test('molla ed eco si spengono da sole: niente fischio che cresce', async ({ page }) => {
  const errori = raccogliErrori(page)
  await apri(page)
  test.skip(!(await haAudioWeb(page)), "Questo browser di prova non ha l'audio web (WebKit su Windows)")
  await vista(page, 'Dub')
  const livello = async () => {
    const db = await dub(page).locator('.vu__barra').first().getAttribute('data-db')
    return db === '-inf' ? -Infinity : Number(db)
  }
  // a beat fermo la molla scossa deve tacere in pochi secondi (con la gobba dei filtri cresceva fino al massimo)
  await dub(page).getByRole('button', { name: 'Colpo di molla' }).click()
  await expect.poll(livello, { timeout: 8000 }).toBeGreaterThan(-60)
  await expect.poll(livello, { timeout: 6000 }).toBeLessThan(-60)
  // eco al massimo e corto: ogni ripetizione deve uscire più piano della precedente
  await dub(page).getByRole('slider', { name: 'Ripetizioni' }).focus()
  await page.keyboard.press('End')
  await dub(page).getByRole('button', { name: 'Terzina' }).click()
  await dub(page).getByRole('button', { name: 'Sirena' }).hover()
  await page.mouse.down()
  await page.waitForTimeout(300)
  await page.mouse.up()
  await page.waitForTimeout(2000)
  const dopoDue = await livello()
  expect(dopoDue).toBeGreaterThan(-60)
  await page.waitForTimeout(6000)
  expect(await livello()).toBeLessThan(dopoDue - 6)
  expect(errori).toEqual([])
})

test('il WAV con EQ, molla e compressione suona e non gracchia', async ({ page }) => {
  const errori = raccogliErrori(page)
  await apri(page)
  test.skip(!(await haAudioWeb(page)), "Questo browser di prova non ha l'audio web (WebKit su Windows)")
  await vista(page, 'Dub')
  await dub(page).getByRole('button', { name: 'Molla', exact: true }).click()
  const compressione = dub(page).getByRole('slider', { name: 'Compressione' })
  await compressione.focus()
  await page.keyboard.press('End')
  await vediMixer(page)
  await page.getByRole('button', { name: /^Suono di Kick:/ }).click()
  const scheda = page.getByRole('dialog', { name: 'Suono di Kick' })
  await scheda.getByRole('slider', { name: 'Bassi', exact: true }).focus()
  await page.keyboard.press('End')
  await scheda.getByRole('button', { name: 'Fatto' }).click()

  const { picco } = await esportaUnaBattuta(page)
  expect(picco).toBeGreaterThan(3000)
  expect(picco).toBeLessThan(32767)
  expect(errori).toEqual([])
})

/* ---------- Fase 5: pattern, canzone, sampler, Annulla/Ripeti ---------- */

const pattern = (page: Page, id: string) => page.getByRole('button', { name: new RegExp(`^Pattern ${id}(,|$)`) })
const canzone = (page: Page) => page.getByRole('dialog', { name: 'Canzone' })
const sampler = (page: Page) => page.locator('.pannello-sampler')

/** Un WAV mono di 2 s con 4 colpi (a 0,1 / 0,6 / 1,1 / 1,6 s), per il sampler */
function wavColpi() {
  const rate = 44100
  const n = rate * 2
  const wav = Buffer.alloc(44 + n * 2)
  wav.write('RIFF', 0, 'ascii')
  wav.writeUInt32LE(36 + n * 2, 4)
  wav.write('WAVEfmt ', 8, 'ascii')
  wav.writeUInt32LE(16, 16)
  wav.writeUInt16LE(1, 20)
  wav.writeUInt16LE(1, 22)
  wav.writeUInt32LE(rate, 24)
  wav.writeUInt32LE(rate * 2, 28)
  wav.writeUInt16LE(2, 32)
  wav.writeUInt16LE(16, 34)
  wav.write('data', 36, 'ascii')
  wav.writeUInt32LE(n * 2, 40)
  for (let i = 0; i < n; i++) {
    const t = i / rate
    const colpo = [0.1, 0.6, 1.1, 1.6].find((s) => t >= s && t < s + 0.2)
    const a = colpo === undefined ? 0 : Math.exp(-(t - colpo) * 20) * Math.sin(2 * Math.PI * 220 * t) * 0.8
    wav.writeInt16LE(Math.round(a * 32767), 44 + i * 2)
  }
  return wav
}

test('pattern: A e B hanno note e kit diversi, e restano dopo il ricaricamento', async ({ page }) => {
  await apri(page)
  await expect(pattern(page, 'A')).toHaveAttribute('aria-pressed', 'true')
  await expect(step(page, 'Kick', 1)).toHaveAttribute('aria-pressed', 'true')

  await pattern(page, 'B').click()
  await expect(pattern(page, 'B')).toHaveAttribute('aria-pressed', 'true')
  await expect(step(page, 'Kick', 1)).toHaveAttribute('aria-pressed', 'false') // B parte vuoto
  await step(page, 'Snare', 2).click()
  await vediMixer(page)
  await page.getByRole('combobox', { name: 'Kit del pattern B' }).selectOption('dancehall')

  await page.waitForTimeout(600) // il lavoro in corso si salva 0,4 s dopo l'ultima modifica
  await apri(page)
  await expect(pattern(page, 'B')).toHaveAttribute('aria-pressed', 'true')
  await vediMixer(page)
  await expect(page.getByRole('combobox', { name: 'Kit del pattern B' })).toHaveValue('dancehall')
  await pattern(page, 'A').click()
  await expect(page.getByRole('combobox', { name: 'Kit del pattern A' })).toHaveValue('boom-bap')
  await vista(page, 'Batteria')
  await expect(step(page, 'Kick', 1)).toHaveAttribute('aria-pressed', 'true')
  await expect(step(page, 'Snare', 2)).toHaveAttribute('aria-pressed', 'false')
})

test('Annulla e Ripeti: uno step, una manopola girata è un passo solo, Ctrl+Z', async ({ page }) => {
  await apri(page)
  const annulla = page.getByRole('button', { name: 'Annulla', exact: true })
  const ripeti = page.getByRole('button', { name: 'Ripeti', exact: true })
  await expect(annulla).toBeDisabled()

  await step(page, 'Kick', 2).click()
  await expect(step(page, 'Kick', 2)).toHaveAttribute('aria-pressed', 'true')
  await annulla.click()
  await expect(step(page, 'Kick', 2)).toHaveAttribute('aria-pressed', 'false')
  await ripeti.click()
  await expect(step(page, 'Kick', 2)).toHaveAttribute('aria-pressed', 'true')
  await expect(ripeti).toBeDisabled()

  await vediMixer(page)
  await page.getByRole('button', { name: /^Suono di Kick:/ }).click()
  const scheda = page.getByRole('dialog', { name: 'Suono di Kick' })
  const intonazione = scheda.getByRole('slider', { name: 'Intonazione', exact: true })
  const prima = await intonazione.getAttribute('aria-valuenow')
  await intonazione.focus()
  for (let i = 0; i < 4; i++) await page.keyboard.press('ArrowUp')
  await expect(intonazione).not.toHaveAttribute('aria-valuenow', prima!)
  await page.keyboard.press('ControlOrMeta+z') // le 4 frecce di fila sono un passo solo
  await expect(intonazione).toHaveAttribute('aria-valuenow', prima!)
  await page.keyboard.press('ControlOrMeta+Shift+z')
  await expect(intonazione).not.toHaveAttribute('aria-valuenow', prima!)
})

test('canzone: aggiungi, sposta e togli i blocchi; suona A e poi B', async ({ page }) => {
  const errori = raccogliErrori(page)
  await apri(page)
  await page.getByRole('button', { name: 'Canzone', exact: true }).click()
  const fila = canzone(page).getByRole('list', { name: 'Blocchi della canzone' })
  await expect(fila.getByRole('listitem')).toHaveCount(1)
  await canzone(page).getByRole('button', { name: 'Aggiungi il pattern B' }).click()
  await canzone(page).getByRole('button', { name: 'Aggiungi il pattern C' }).click()
  await expect(fila.getByRole('listitem')).toHaveCount(3)

  await canzone(page).getByRole('button', { name: 'Blocco 3: pattern C' }).click()
  await canzone(page).getByRole('button', { name: 'Prima', exact: true }).click()
  await expect(canzone(page).getByRole('button', { name: 'Blocco 2: pattern C' })).toBeVisible()
  await canzone(page).getByRole('button', { name: 'Togli', exact: true }).click()
  await expect(fila.getByRole('listitem')).toHaveCount(2)
  await expect(canzone(page).getByRole('button', { name: 'Blocco 2: pattern B' })).toBeVisible()

  await canzone(page).getByRole('button', { name: 'Copia A in B' }).click()
  await expect(pattern(page, 'B')).not.toHaveAccessibleName(/vuoto/)
  const suona = canzone(page).getByRole('button', { name: 'Suona la canzone' })
  await suona.click()
  await expect(suona).toHaveAttribute('aria-pressed', 'true')
  await canzone(page).getByRole('button', { name: 'Fatto' }).click()

  if (!(await haAudioWeb(page))) return // WebKit su Windows: niente audio, il resto è provato
  await page.getByRole('button', { name: 'Play' }).click()
  await expect(pattern(page, 'A')).toHaveAccessibleName(/suona adesso/)
  // Segui è acceso: quando suona il blocco B si apre B
  await expect(pattern(page, 'B')).toHaveAccessibleName(/suona adesso/, { timeout: 8000 })
  await expect(pattern(page, 'B')).toHaveAttribute('aria-pressed', 'true')
  await page.getByRole('button', { name: 'Stop' }).click()
  expect(errori).toEqual([])
})

test('export di tutta la canzone: dura quanto i blocchi più la coda', async ({ page }) => {
  const errori = raccogliErrori(page)
  await apri(page)
  test.skip(!(await haAudioWeb(page)), "Questo browser di prova non ha l'audio web (WebKit su Windows)")
  await page.getByRole('button', { name: 'Canzone', exact: true }).click()
  await canzone(page).getByRole('button', { name: 'Aggiungi il pattern A' }).click()
  await canzone(page).getByRole('button', { name: 'Fatto' }).click()

  const foglio = page.getByRole('dialog', { name: 'Esporta audio' })
  await (await apriFile(page)).getByRole('button', { name: 'Esporta audio (WAV)…' }).click()
  await expect(foglio.getByRole('button', { name: /^Tutta la canzone/ })).toHaveAttribute('aria-pressed', 'true')
  await foglio.getByRole('button', { name: 'Crea il file audio' }).click()
  const salva = foglio.getByRole('button', { name: /^(Salva il file|Condividi o salva)$/ })
  await expect(salva).toBeVisible({ timeout: 20_000 })
  const download = page.waitForEvent('download')
  await salva.click()
  const { secondi, picco } = leggiWav(await readFile(await (await download).path()))
  // 2 blocchi da 1 battuta a 90 BPM, più 2 secondi di coda
  expect(secondi).toBeCloseTo((2 * 16) / 6 + 2, 1)
  expect(picco).toBeGreaterThan(3000)
  expect(picco).toBeLessThan(32767)
  expect(errori).toEqual([])
})

test('sampler: apre un audio, lo taglia, i pad e la griglia suonano, il file .json lo porta con sé', async ({ page }) => {
  const errori = raccogliErrori(page)
  await page.setViewportSize(MISURE.iphoneVerticale)
  await apri(page)
  test.skip(!(await haAudioWeb(page)), "Questo browser di prova non ha l'audio web (WebKit su Windows)")
  await vista(page, 'Sampler')
  await sampler(page).locator('input[type=file]').setInputFiles({ name: 'colpi.wav', mimeType: 'audio/wav', buffer: wavColpi() })
  await expect(sampler(page).getByRole('status')).toHaveText('“colpi” tagliato in 8 pezzi.')
  const pads = sampler(page).getByRole('group', { name: 'Pad del sampler' }).getByRole('button')
  await expect(pads).toHaveCount(8)
  await sampler(page).getByRole('button', { name: '16 pezzi' }).click()
  await expect(pads).toHaveCount(16)
  await sampler(page).getByRole('button', { name: '8 pezzi' }).click()
  await sampler(page).getByRole('button', { name: 'Sui colpi' }).click()
  await pads.nth(1).click()
  // il secondo pezzo parte poco prima del secondo colpo (0,6 s) o a metà tra i primi due
  await expect(sampler(page).getByRole('slider', { name: 'Inizio del pezzo 2' })).toHaveAttribute('aria-valuetext', /^0,(3|5)\d s$/)

  // tutto quello che si tocca nel sampler è grande almeno 44 px, i pad almeno 72
  const misure = await sampler(page)
    .locator('button:visible, input:visible')
    .evaluateAll((els) => els.map((e) => [e.getAttribute('aria-label') ?? e.textContent, e.getBoundingClientRect().width, e.getBoundingClientRect().height]))
  expect(misure.filter(([, w, h]) => Number(w) < 44 || Number(h) < 44)).toEqual([])
  expect(await pads.first().evaluate((e) => e.getBoundingClientRect().height)).toBeGreaterThanOrEqual(72)

  await step(page, 'Pad 1', 1).click()
  await expect(step(page, 'Pad 1', 1)).toHaveAttribute('aria-pressed', 'true')
  // solo il sampler: il WAV deve avere suono, quindi il pad suona nella griglia
  await vediMixer(page)
  await page.getByRole('button', { name: 'Solo: Sampler' }).click()
  const { picco } = await esportaUnaBattuta(page)
  expect(picco).toBeGreaterThan(1000)

  // il file del progetto porta dentro il suono
  const download = page.waitForEvent('download')
  await (await apriFile(page)).getByRole('button', { name: 'Scarica il file del progetto' }).click()
  const percorso = await (await download).path()
  const dati = JSON.parse(await readFile(percorso, 'utf8'))
  expect(dati.sampler.sampleName).toBe('colpi')
  expect(dati.samples[dati.sampler.sound]).toMatchObject({ name: 'colpi', type: 'audio/wav' })

  // svuoto il magazzino dei suoni: riaprendo il file il suono torna
  await page.evaluate(
    () =>
      new Promise<void>((fatto) => {
        const r = indexedDB.open('radici')
        r.onsuccess = () => {
          const tx = r.result.transaction('campioni', 'readwrite')
          tx.objectStore('campioni').clear()
          tx.oncomplete = () => {
            r.result.close()
            fatto()
          }
        }
      }),
  )
  const scelta = page.waitForEvent('filechooser')
  await (await apriFile(page)).getByRole('button', { name: 'Apri un file…' }).click()
  await (await scelta).setFiles(percorso)
  await expect(barraBeat(page)).toHaveAccessibleName(/^Il mio beat, non salvato/)
  const quanti = await page.evaluate(
    () =>
      new Promise<number>((fatto) => {
        const r = indexedDB.open('radici')
        r.onsuccess = () => {
          const c = r.result.transaction('campioni').objectStore('campioni').count()
          c.onsuccess = () => {
            r.result.close()
            fatto(c.result)
          }
        }
      }),
  )
  expect(quanti).toBe(1)
  expect(errori).toEqual([])
})

// il microfono finto (un suono di prova) lo accende playwright.config.ts solo nel profilo computer
test('Registra col microfono mette la registrazione nel sampler', async ({ page }, info) => {
  test.skip(info.project.name !== 'computer', 'Il microfono finto esiste solo nel profilo computer')
  const errori = raccogliErrori(page)
  await apri(page)
  await vista(page, 'Sampler')
  const registra = sampler(page).getByRole('button', { name: 'Registra col microfono' })
  await registra.click()
  await expect(registra).toHaveAttribute('aria-pressed', 'true')
  await page.waitForTimeout(1500)
  await registra.click()
  await expect(sampler(page).getByRole('status')).toHaveText(/^“Microfono \d\d:\d\d” tagliato in 8 pezzi\.$/, { timeout: 10_000 })
  await expect(sampler(page).getByRole('group', { name: 'Pad del sampler' }).getByRole('button')).toHaveCount(8)
  expect(errori).toEqual([])
})

// ---------- Fase 6: Impara, Guida, giro guidato e fumetti ----------

const imparaDellaVista = (page: Page) => page.getByRole('button', { name: /^Impara: spiega la vista/ })
const finestraImpara = (page: Page) => page.getByRole('dialog', { name: 'Impara' })
/** accesi e spenti delle prime tre righe della batteria, per vedere se il beat è cambiato */
const fotoBatteria = (page: Page) =>
  page.locator('.griglia .step').evaluateAll((els) => els.slice(0, 48).map((e) => e.getAttribute('aria-pressed')).join(''))

test('il "?" apre la scheda della vista aperta; Senti fa sentire un esempio senza cambiare il beat', async ({ page }) => {
  const errori = raccogliErrori(page)
  await apri(page)
  const prima = await fotoBatteria(page)
  const stato = await page.locator('.file-barra__stato').textContent()

  await vista(page, 'Basso')
  await imparaDellaVista(page).click()
  const impara = finestraImpara(page)
  await expect(impara.getByRole('heading', { name: 'Basso', level: 3 })).toBeFocused()
  const senti = impara.getByRole('button', { name: /^▶?\s*Basso reggae/ })
  if (await haAudioWeb(page)) {
    await senti.click()
    await expect(senti).toHaveAttribute('aria-pressed', 'true')
    await expect(page.locator('.tamburello__pelle')).toHaveText('Stop')
  }
  // un'altra sezione ferma l'esempio
  await impara.getByRole('button', { name: 'Generi', exact: true }).click()
  await expect(page.locator('.tamburello__pelle')).toHaveText('Play')
  await impara.getByRole('button', { name: /^Reggaeton/ }).click()
  await expect(impara.getByRole('heading', { name: /Reggaeton/, level: 3 })).toBeVisible()
  await impara.getByRole('button', { name: 'Chiudi', exact: true }).click()
  await expect(impara).toBeHidden()

  // il beat è com'era: nessuna modifica
  await vista(page, 'Batteria')
  expect(await fotoBatteria(page)).toBe(prima)
  await expect(page.locator('.file-barra__stato')).toHaveText(stato!)

  // anche Mixer, scheda Suono e Canzone hanno il loro "?"
  await vediMixer(page)
  await page.getByRole('button', { name: 'Impara: a cosa serve il mixer' }).click()
  await expect(impara.getByRole('heading', { name: /Mixer/, level: 3 })).toBeVisible()
  await page.keyboard.press('Escape')
  await page.getByRole('button', { name: /^Suono di Melodia:/ }).click()
  await page.getByRole('button', { name: 'Impara: a cosa serve Melodia' }).click()
  await expect(impara.getByRole('heading', { name: /Melodia/, level: 3 })).toBeVisible()
  await page.keyboard.press('Escape')
  await page.getByRole('button', { name: 'Canzone', exact: true }).click()
  await page.getByRole('button', { name: 'Impara: come funzionano pattern e canzone' }).click()
  await expect(impara.getByRole('heading', { name: 'Canzone e pattern', level: 3 })).toBeVisible()
  expect(errori).toEqual([])
})

test('lezione BPM: schermate, la domanda "quale senti?" e Provalo nel mio beat, che si annulla', async ({ page }) => {
  await apri(page)
  await expect(velocita(page)).toHaveText('90 BPM')
  await imparaDellaVista(page).click()
  const impara = finestraImpara(page)
  await impara.getByRole('button', { name: 'Lezioni', exact: true }).click()
  await impara.getByRole('button', { name: /^Velocità: i BPM/ }).click()
  await expect(impara.getByText('Schermata 1 di 6')).toBeVisible()
  for (let i = 0; i < 4; i++) await impara.getByRole('button', { name: 'Avanti →' }).click()

  // la domanda: l'app sceglie a caso, la risposta dice se era giusta e mostra quella vera
  await impara.getByRole('button', { name: /Fammi sentire/ }).click()
  await impara.getByRole('group', { name: 'La tua risposta' }).getByRole('button', { name: 'Lento' }).click()
  await expect(impara.locator('.impara__esito')).toHaveText(/^(Giusto! Era: Lento\.|No, era: Veloce\.)/)
  await expect(impara.locator('[data-giusta]')).toHaveCount(1)

  await impara.getByRole('button', { name: 'Avanti →' }).click()
  await impara.getByRole('button', { name: '140 BPM (trap)' }).click()
  await expect(impara.getByText(/Fatto: "140 BPM \(trap\)"/)).toBeVisible()
  await impara.getByRole('button', { name: 'Fine' }).click()
  await page.keyboard.press('Escape')
  await expect(velocita(page)).toHaveText('140 BPM')
  await page.getByRole('button', { name: 'Annulla', exact: true }).click()
  await expect(velocita(page)).toHaveText('90 BPM')
})

test('Idee: un’idea Dancehall cambia batteria e accordi, Un’altra idea ne fa un’altra, Annulla torna indietro', async ({ page }) => {
  await apri(page)
  const prima = await fotoBatteria(page)
  await imparaDellaVista(page).click()
  const impara = finestraImpara(page)
  await impara.getByRole('button', { name: 'Idee', exact: true }).click()
  await impara.getByRole('button', { name: 'Dancehall', exact: true }).click()
  await impara.getByRole('button', { name: 'Dammi un’idea' }).click()
  await expect(impara.getByRole('status').filter({ hasText: 'Idea Dancehall nel pattern A' })).toBeVisible()
  await page.keyboard.press('Escape')
  const idea1 = await fotoBatteria(page)
  expect(idea1).not.toBe(prima)
  await vista(page, 'Accordi')
  await expect(casella(page, 1, 'prima')).not.toHaveAccessibleName(/vuota/)

  await imparaDellaVista(page).click()
  await impara.getByRole('button', { name: 'Idee', exact: true }).click()
  // le parti si scelgono: senza nessuna parte non si inventa niente
  for (const parte of ['Batteria', 'Basso', 'Accordi']) await impara.getByRole('button', { name: parte, exact: true }).click()
  await expect(impara.getByText('Scegli almeno una parte.')).toBeVisible()
  await impara.getByRole('button', { name: 'Batteria', exact: true }).click()
  await impara.getByRole('button', { name: 'Dammi un’idea' }).click()
  await impara.getByRole('button', { name: 'Annulla', exact: true }).click()
  await expect(impara.getByText('Tornato come prima.')).toBeVisible()
  await expect(impara.getByRole('button', { name: 'Annulla', exact: true })).toBeHidden()
  await page.keyboard.press('Escape')
  await vista(page, 'Batteria')
  expect(await fotoBatteria(page)).toBe(idea1)
  await page.getByRole('button', { name: 'Annulla', exact: true }).click()
  expect(await fotoBatteria(page)).toBe(prima)
})

test('Guida: i capitoli portano alla vista giusta', async ({ page }) => {
  await apri(page)
  await imparaDellaVista(page).click()
  const impara = finestraImpara(page)
  await impara.getByRole('button', { name: 'Guida', exact: true }).click()
  await impara.getByRole('button', { name: 'Sampler', exact: true }).click()
  await impara.getByRole('button', { name: 'Portami lì' }).click()
  await expect(impara).toBeHidden()
  await expect(page.getByRole('heading', { name: 'Sampler', level: 2 })).toBeVisible()
})

test('giro guidato: l’invito c’è solo la prima volta e ogni tappa illumina un tasto visibile', async ({ page }) => {
  // la prima apertura come un telefono nuovo; dopo il giro l'invito non torna
  await page.addInitScript(() => {
    if (sessionStorage.getItem('nuovo')) return
    sessionStorage.setItem('nuovo', 'sì')
    localStorage.removeItem('radici-tour')
  })
  await apri(page)
  const invito = page.getByRole('region', { name: 'Benvenuto' })
  await invito.getByRole('button', { name: 'Fai il giro' }).click()
  await expect(invito).toBeHidden()
  const giro = page.getByRole('dialog', { name: /./ }).filter({ has: page.locator('.tour__conta') })
  const totale = Number((await giro.locator('.tour__conta').textContent())!.match(/di (\d+)/)![1])
  expect(totale).toBe((page.viewportSize()?.width ?? 0) >= 700 ? 11 : 12)
  // il fuoco parte da Avanti e col Tab non scappa sulla pagina dietro
  await expect(giro.getByRole('button', { name: 'Avanti →' })).toBeFocused()
  for (let t = 0; t < 4; t++) await page.keyboard.press('Tab')
  expect(await page.evaluate(() => !!document.activeElement?.closest('.tour, [data-tour-acceso]'))).toBe(true)
  for (let i = 1; i <= totale; i++) {
    await expect(giro.locator('.tour__conta')).toHaveText(`Giro guidato, tappa ${i} di ${totale}`)
    await expect(page.locator('[data-tour-acceso]')).toBeInViewport()
    await giro.getByRole('button', { name: i === totale ? 'Fine' : 'Avanti →' }).click()
  }
  await expect(giro).toBeHidden()
  await expect(page.locator('[data-tour-acceso]')).toHaveCount(0)
  await expect(page.locator('.tamburello')).toBeFocused()
  await apri(page)
  await expect(invito).toBeHidden()
})

test('sul computer il mouse fermo su un comando fa comparire a cosa serve', async ({ page }, info) => {
  test.skip(info.project.name !== 'computer', 'Il fumetto è per il mouse: sul telefono ci sono i tasti "?"')
  await apri(page)
  await page.getByRole('button', { name: 'Salva', exact: true }).hover()
  await expect(page.getByRole('tooltip')).toHaveText(/Salva il beat nell’app/)
  await page.mouse.move(5, 700)
  await expect(page.getByRole('tooltip')).toBeHidden()
})

// ---------- Fase 7: lavorare con Claude ----------
const finestra = (page: Page, nome: string) => page.getByRole('dialog', { name: nome })
async function apriDalFile(page: Page, voce: string) {
  await (await apriFile(page)).getByRole('button', { name: voce }).click()
}
// la risposta di Claude: chiacchiere intorno, BPM e kick cambiati (kick anche al passo 5)
const RISPOSTA = `Ecco il beat più carico!
\`\`\`
bpm: 96
== Pattern A ==
kick: X . . . | X . . . | X . . . | X . . .
\`\`\`
Fammi sapere come suona.`

test('Manda a Claude: la nota resta nel beat, il testo porta il beat, Copia lo mette negli appunti', async ({ page }, info) => {
  const errori = raccogliErrori(page)
  await apri(page)
  await apriDalFile(page, 'Manda a Claude…')
  const manda = finestra(page, 'Manda a Claude')
  await manda.getByRole('textbox', { name: 'Note per Claude' }).fill('ritornello più carico')
  const testo = manda.getByRole('textbox', { name: 'Il testo per Claude' })
  await expect(testo).toHaveValue(/^# Ciao Claude!/)
  await expect(testo).toHaveValue(/note per claude: ritornello più carico\nbpm: 90\n/)
  await expect(testo).toHaveValue(/\nkick: X \. \. \. \| /)
  if (info.project.name === 'computer') {
    await page.context().grantPermissions(['clipboard-read', 'clipboard-write'])
    await manda.getByRole('button', { name: 'Copia il testo' }).click()
    await expect(manda.getByRole('status')).toHaveText(/^Copiato!/)
    // gli appunti di Windows scrivono gli a capo come \r\n
    const appunti = await page.evaluate(() => navigator.clipboard.readText())
    expect(appunti.replace(/\r\n/g, '\n')).toBe(await testo.inputValue())
  }
  // la nota viaggia anche nel file
  const download = page.waitForEvent('download')
  await manda.getByRole('button', { name: 'Scarica anche il file .json' }).click()
  const json = JSON.parse(await readFile(await (await download).path(), 'utf8'))
  expect(json).toMatchObject({ schemaVersion: 7, note: 'ritornello più carico' })
  await page.waitForTimeout(800) // il lavoro in corso si salva da solo dopo 0,4 s
  await apri(page)
  await apriDalFile(page, 'Manda a Claude…')
  await expect(manda.getByRole('textbox', { name: 'Note per Claude' })).toHaveValue('ritornello più carico')
  expect(errori).toEqual([])
})

test('Importa da Claude: un testo sbagliato lo dice, Controlla mostra cosa cambia, Usa questa versione e Annulla', async ({
  page,
}) => {
  const errori = raccogliErrori(page)
  await apri(page)
  await salvaConNome(page, 'Prova Claude')
  await apriDalFile(page, 'Importa da Claude…')
  const importa = finestra(page, 'Importa da Claude')
  const risposta = importa.getByRole('textbox', { name: 'La risposta di Claude' })
  await risposta.fill('Ciao, ecco il beat!')
  await importa.getByRole('button', { name: 'Controlla' }).click()
  await expect(importa.getByRole('alert')).toHaveText(/^Non trovo un beat di Radici/)

  await risposta.fill(RISPOSTA)
  await importa.getByRole('button', { name: 'Controlla' }).click()
  const cambia = importa.getByRole('region', { name: 'Cosa cambia' })
  // il fuoco va sul risultato: VoiceOver lo legge subito
  await expect(cambia.getByRole('heading', { name: 'Cosa cambia rispetto al tuo beat' })).toBeFocused()
  await expect(cambia.getByRole('listitem')).toHaveText(['Velocità: 90 → 96 BPM', 'Pattern A, Kick: 3 → 4 colpi'])
  // l'ascolto non tocca il beat
  await expect(step(page, 'Kick', 5)).toHaveAttribute('aria-pressed', 'false')

  await cambia.getByRole('button', { name: 'Usa questa versione' }).click()
  await expect(importa).toBeHidden()
  await expect(velocita(page)).toHaveText('96 BPM')
  await expect(step(page, 'Kick', 5)).toHaveAttribute('aria-pressed', 'true')
  await expect(barraBeat(page)).toHaveAccessibleName('Prova Claude, salvato. Apri I miei beat')

  await page.getByRole('button', { name: 'Annulla', exact: true }).click()
  await expect(velocita(page)).toHaveText('90 BPM')
  await expect(step(page, 'Kick', 5)).toHaveAttribute('aria-pressed', 'false')

  // la versione di prima e quella di Claude restano in Versioni
  await apriDalFile(page, 'Versioni del beat…')
  // "Prima di Claude" uguale all'ultimo Salva non si ripete: la versione di prima è quella salvata
  const righe = finestra(page, 'Versioni del beat').getByRole('listitem')
  await expect(righe).toHaveCount(2)
  await expect(righe.nth(0)).toContainText('Da Claude')
  await expect(righe.nth(1)).toContainText('Salvato')
  expect(errori).toEqual([])
})

test('Versioni: nascono salvando, Torna a questa rimette quella vecchia; un beat mai salvato lo spiega', async ({ page }) => {
  await apri(page)
  await apriDalFile(page, 'Versioni del beat…')
  const versioni = finestra(page, 'Versioni del beat')
  await expect(versioni).toContainText('Le versioni nascono quando salvi il beat')
  await page.keyboard.press('Escape')

  await salvaConNome(page, 'Due versioni')
  await step(page, 'Clap', 3).click()
  await page.getByRole('button', { name: 'Salva', exact: true }).click()
  await expect(page.locator('.avviso')).toHaveText('Salvato')

  await apriDalFile(page, 'Versioni del beat…')
  const righe = versioni.getByRole('listitem')
  await expect(righe).toHaveCount(2)
  await expect(righe.nth(0)).toContainText('uguale al beat aperto')
  await expect(righe.nth(0).getByRole('button', { name: 'Torna a questa' })).toBeDisabled()
  await righe.nth(1).getByRole('button', { name: 'Torna a questa' }).click()
  await expect(versioni).toBeHidden()
  await expect(step(page, 'Clap', 3)).toHaveAttribute('aria-pressed', 'false')
  await expect(page.locator('.avviso')).toHaveText(/^Versione rimessa/)
  await expect(barraBeat(page)).toHaveAccessibleName('Due versioni, non salvato. Apri I miei beat')
})

// ---------- Fase 8: Radici online (il centralino è finto: risponde page.route) ----------
interface Richiesta {
  metodo: string
  strada: string
  corpo: { progetto?: { name: string; bpm: number }; aggiornato?: number } | undefined
  token: string | undefined
}

async function centralinoFinto(page: Page) {
  const richieste: Richiesta[] = []
  const stato = { proposte: [] as unknown[] }
  const cors = {
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE',
    'Access-Control-Allow-Headers': 'Authorization, Content-Type',
  }
  await page.route('**/api/**', async (route) => {
    const req = route.request()
    if (req.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: cors })
    const strada = new URL(req.url()).pathname
    const dati = req.postData()
    richieste.push({ metodo: req.method(), strada, corpo: dati ? JSON.parse(dati) : undefined, token: req.headers().authorization })
    const json = (corpo: unknown) => route.fulfill({ status: 200, headers: cors, contentType: 'application/json', body: JSON.stringify(corpo) })
    if (strada === '/api/collega') return json({ codice: 'ABCD-EFGH', segreto: 'segreto', indirizzo: 'https://radici.test/collega?codice=ABCD-EFGH' })
    if (strada === '/api/collega/attesa') {
      // la prima volta il codice non è ancora approvato
      const volte = richieste.filter((r) => r.strada === strada).length
      return json(volte < 2 ? { pronto: false } : { pronto: true, token: 'token-di-prova', utente: 'enea-tech' })
    }
    if (strada === '/api/beat' && req.method() === 'GET') return json([])
    if (strada === '/api/proposte' && req.method() === 'GET') return json(stato.proposte)
    return json({ ok: true })
  })
  const put = () => richieste.filter((r) => r.metodo === 'PUT').at(-1)
  const cancellato = (strada: string) => richieste.some((r) => r.metodo === 'DELETE' && r.strada === strada)
  return { richieste, stato, put, cancellato }
}

const striscia = (page: Page) => page.getByRole('region', { name: 'Proposta di Claude' })
/** l'app guarda le proposte quando torna in primo piano */
const tornaInPrimoPiano = (page: Page) => page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')))

test.describe('Radici online', () => {
  // il service worker non deve rispondere al posto del centralino finto
  test.use({ serviceWorkers: 'block' })

  test('Collega con il codice, Salva manda il beat, la proposta di Claude si controlla e si usa, Scollega', async ({ page }) => {
    const errori = raccogliErrori(page)
    const c = await centralinoFinto(page)
    await apri(page)
    await apriDalFile(page, 'Radici online…')
    const online = finestra(page, 'Radici online e Claude')
    await online.getByRole('button', { name: 'Collega' }).click()
    await expect(online.getByText('ABCD-EFGH')).toBeFocused()
    await expect(online.getByRole('link', { name: 'Apri la pagina di accesso' })).toHaveAttribute('href', /^https:\/\/.+\/collega\?codice=ABCD-EFGH$/)
    await expect(online).toContainText('Collegata come enea-tech', { timeout: 10_000 })
    await expect(online.getByRole('textbox', { name: 'Indirizzo per Claude' })).toHaveValue(/^https:\/\/.+\/mcp$/)
    await page.keyboard.press('Escape')

    await salvaConNome(page, 'Sole di Lecce')
    await expect.poll(() => c.put()?.corpo?.progetto?.name).toBe('Sole di Lecce')
    const put = c.put()!
    expect(put.token).toBe('Bearer token-di-prova')
    const id = put.strada.split('/').pop()!

    c.stato.proposte = [
      {
        beatId: decodeURIComponent(id),
        nome: 'Sole di Lecce',
        progetto: { ...put.corpo!.progetto, bpm: 96 },
        spiegazione: 'Un filo più veloce.',
        baseAggiornato: put.corpo!.aggiornato,
        creata: 1,
      },
    ]
    await tornaInPrimoPiano(page)
    await expect(striscia(page)).toContainText('Claude ha preparato una versione di “Sole di Lecce”.')
    await striscia(page).getByRole('button', { name: 'Controlla' }).click()
    const proposta = finestra(page, 'Proposta di Claude')
    await expect(proposta).toContainText('Un filo più veloce.')
    await expect(proposta.getByRole('listitem')).toHaveText(['Velocità: 90 → 96 BPM'])
    // l'ascolto e la finestra non toccano il beat
    await expect(velocita(page)).toHaveText('90 BPM')
    await expect(proposta.getByRole('heading', { name: 'Claude dice' })).toBeFocused()
    await proposta.getByRole('button', { name: 'Usa questa versione' }).click()
    await expect(proposta).toBeHidden()
    // la striscia è sparita: il fuoco torna su File, non in cima alla pagina
    await expect(page.getByRole('button', { name: 'File', exact: true })).toBeFocused()
    await expect(velocita(page)).toHaveText('96 BPM')
    await expect(barraBeat(page)).toHaveAccessibleName('Sole di Lecce, salvato. Apri I miei beat')
    await expect.poll(() => c.cancellato(`/api/proposte/${id}`)).toBe(true)
    await expect(striscia(page)).toBeHidden()
    // "Da Claude" è un salvataggio: anche lui va online
    await expect.poll(() => c.put()?.corpo?.progetto?.bpm).toBe(96)

    await apriDalFile(page, 'Radici online…')
    await online.getByRole('button', { name: 'Scollega' }).click()
    await expect.poll(() => c.cancellato('/api/sessione')).toBe(true)
    await apriDalFile(page, 'Radici online…')
    await expect(online.getByRole('button', { name: 'Collega' })).toBeVisible()
    expect(errori).toEqual([])
  })

  test('Non la voglio scarta la proposta; un beat che non è sul telefono si apre come beat nuovo', async ({ page }) => {
    const c = await centralinoFinto(page)
    await page.addInitScript(() => localStorage.setItem('radici-online', JSON.stringify({ token: 'token-di-prova', utente: 'enea-tech' })))
    await apri(page)
    await salvaConNome(page, 'Notte')
    await expect.poll(() => c.put()?.corpo?.progetto?.name).toBe('Notte')
    const put = c.put()!
    const id = put.strada.split('/').pop()!
    c.stato.proposte = [
      { beatId: 'dal-computer', nome: 'Dal computer', progetto: { ...put.corpo!.progetto, name: 'Dal computer', bpm: 100 }, spiegazione: 'Prova.', baseAggiornato: 1, creata: 2 },
      { beatId: decodeURIComponent(id), nome: 'Notte', progetto: { ...put.corpo!.progetto, bpm: 120 }, spiegazione: '', baseAggiornato: put.corpo!.aggiornato, creata: 1 },
      // una proposta rotta non entra
      { beatId: 'rotta', nome: 'Rotta', progetto: { bpm: 'tanti' }, spiegazione: '', baseAggiornato: 1, creata: 1 },
    ]
    await tornaInPrimoPiano(page)
    await expect(striscia(page)).toContainText('Claude ha preparato una versione di “Dal computer” (e altre 1).')
    await striscia(page).getByRole('button', { name: 'Controlla' }).click()
    const proposta = finestra(page, 'Proposta di Claude')
    await expect(proposta).toContainText('non è su questo telefono')
    await proposta.getByRole('button', { name: 'Apri come beat nuovo' }).click()
    await expect(barraBeat(page)).toHaveAccessibleName('Dal computer, non salvato. Apri I miei beat')
    await expect(velocita(page)).toHaveText('100 BPM')
    await expect.poll(() => c.cancellato('/api/proposte/dal-computer')).toBe(true)

    await expect(striscia(page)).toContainText('Claude ha preparato una versione di “Notte”.')
    await striscia(page).getByRole('button', { name: 'Controlla' }).click()
    await expect(proposta.getByRole('listitem')).toHaveText(['Velocità: 90 → 120 BPM'])
    await proposta.getByRole('button', { name: 'Non la voglio' }).click()
    await expect(proposta).toBeHidden()
    await expect(page.locator('.avviso')).toHaveText('Proposta scartata')
    await expect.poll(() => c.cancellato(`/api/proposte/${id}`)).toBe(true)
    await expect(striscia(page)).toBeHidden()
    await expect(velocita(page)).toHaveText('100 BPM')
  })
})
