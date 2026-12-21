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
  expect(JSON.parse(await readFile(percorso, 'utf8'))).toMatchObject({ schemaVersion: 5, name: 'Viaggio', bpm: 90 })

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
