import { expect, test, type Page } from '@playwright/test'

const haAudioWeb = (page: Page) =>
  page.evaluate(() => 'AudioContext' in window || 'webkitAudioContext' in window)

/** Il pulsante di uno step, es. step(page, 'Kick', 1); trova anche quelli dell'altra pagina */
const step = (page: Page, traccia: string, numero: number) =>
  page.getByRole('button', { name: new RegExp(`^${traccia}, step ${numero}(,|$)`), includeHidden: true })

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

const MISURE = {
  iphoneVerticale: { width: 393, height: 852 },
  iphoneOrizzontale: { width: 852, height: 393 },
  computer: { width: 1280, height: 720 },
}

test('Play fa partire il beat e lo step acceso avanza', async ({ page }) => {
  const errori = raccogliErrori(page)
  await page.goto('./')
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
  await page.goto('./')
  test.skip(await haAudioWeb(page), "Questo browser ha l'audio web")
  await expect(page.getByRole('status')).toContainText('non può suonare')
})

test('un tocco accende lo step, la pressione lunga sceglie forza e raffica', async ({ page }) => {
  await page.goto('./')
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
  await page.goto('./')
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
  await page.goto('./')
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
  await page.goto('./')
  const vistaMixer = page.getByRole('button', { name: 'Mixer', exact: true })
  if (await vistaMixer.isVisible()) await vistaMixer.click()

  await page.getByRole('button', { name: 'Muto: Kick' }).click()
  await page.getByRole('button', { name: 'Solo: Snare' }).click()
  await expect(page.getByRole('button', { name: 'Muto: Kick' })).toHaveAttribute('aria-pressed', 'true')

  const vistaGriglia = page.getByRole('button', { name: 'Griglia', exact: true })
  if (await vistaGriglia.isVisible()) await vistaGriglia.click()
  await expect(page.locator('.riga[data-stato="muto"]')).toContainText('Kick')
  await expect(page.locator('.riga[data-stato="solo"]')).toContainText('Snare')
  await expect(page.locator('.riga[data-stato="zitto"]')).toHaveCount(6)
})

test('iPhone in verticale: due pagine da 8 step', async ({ page }) => {
  await page.setViewportSize(MISURE.iphoneVerticale)
  await page.goto('./')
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
    await page.goto('./')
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
    await page.goto('./')
    await controlla(nome)
  }
  // anche il mixer e il menu dello step su iPhone
  await page.setViewportSize(MISURE.iphoneVerticale)
  await page.goto('./')
  await page.getByRole('button', { name: 'Mixer', exact: true }).click()
  await controlla('mixer su iPhone')
  await page.getByRole('button', { name: 'Griglia', exact: true }).click()
  await step(page, 'Kick', 1).click({ button: 'right' })
  await controlla('menu dello step su iPhone')
})

test('la pagina Crediti nomina la fonte dei campioni', async ({ page }) => {
  await page.goto('./')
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
  await page.goto('./')
  const href = await page.locator('link[rel="manifest"]').getAttribute('href')
  const manifest = await (await request.get(href!)).json()
  expect(manifest.name).toBe('Radici')
  expect(manifest.display).toBe('standalone')

  const apple = await page.locator('link[rel="apple-touch-icon"]').getAttribute('href')
  expect((await request.get(apple!)).ok()).toBe(true)
  expect((await request.get('samples/tr808/bd2550.m4a')).ok()).toBe(true)
})
