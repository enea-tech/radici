import { expect, test, type Page } from '@playwright/test'

const haAudioWeb = (page: Page) =>
  page.evaluate(() => 'AudioContext' in window || 'webkitAudioContext' in window)

test.describe('Hello beat', () => {
  test('il tamburello accende l\'audio senza errori', async ({ page }) => {
    const errori: string[] = []
    page.on('pageerror', (e) => errori.push(e.message))
    page.on('console', (m) => {
      if (m.type() === 'error') errori.push(m.text())
    })

    await page.goto('./')
    test.skip(!(await haAudioWeb(page)), 'Questo browser di prova non ha l\'audio web (WebKit su Windows)')
    await expect(page).toHaveTitle('Radici')
    await expect(page.getByRole('heading', { name: 'Radici' })).toBeVisible()

    const stato = page.getByRole('status')
    await expect(stato).toHaveText("Tocca il tamburello per accendere l'audio.")

    const suona = page.getByRole('button', { name: 'Suona' })
    const box = await suona.boundingBox()
    expect(box!.width).toBeGreaterThanOrEqual(44)
    expect(box!.height).toBeGreaterThanOrEqual(44)

    await suona.click()
    await expect(stato).toContainText('Audio acceso')

    expect(errori).toEqual([])
  })

  test('senza audio web lo dice chiaramente', async ({ page }) => {
    await page.goto('./')
    test.skip(await haAudioWeb(page), 'Questo browser ha l\'audio web')
    await expect(page.getByRole('status')).toContainText('non può suonare')
  })

  test('è installabile: manifest e icone raggiungibili', async ({ page, request }) => {
    await page.goto('./')
    const href = await page.locator('link[rel="manifest"]').getAttribute('href')
    const manifest = await (await request.get(href!)).json()
    expect(manifest.name).toBe('Radici')
    expect(manifest.display).toBe('standalone')

    const apple = await page.locator('link[rel="apple-touch-icon"]').getAttribute('href')
    expect((await request.get(apple!)).ok()).toBe(true)
  })
})
