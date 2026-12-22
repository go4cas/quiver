import { test, expect } from '@playwright/test'

// Smoke test (TECH-SPEC CI-5). Runs at / and under /sub/app/, so URLs stay relative (CI-3).

/** The computed colour of a CSS value, as Basecoat's own styles compute it.
 * @param {import('@playwright/test').Page} page @param {string} value */
const color = (page, value) => page.evaluate((v) => {
  const probe = document.createElement('i')
  probe.style.color = v
  document.body.append(probe)
  const result = getComputedStyle(probe).color
  probe.remove()
  return result
}, value)

test('Basecoat follows every Quiver theme, in light and dark', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'light' })
  await page.goto('./')
  const html = page.locator('html')
  const button = page.getByRole('button', { name: 'Save' })
  const card = page.locator('.card').first()
  const toggle = page.getByRole('button', { name: 'Toggle light/dark mode' })
  const themes = page.getByRole('group', { name: 'Select theme' }).getByRole('button')
  await expect(themes).toHaveCount(5)

  for (const mode of ['light', 'dark']) {
    if (mode === 'dark') await toggle.click()
    await expect(html).toHaveAttribute('data-mode', mode)
    await expect(html).toHaveClass(mode === 'dark' ? 'dark' : '')
    const brands = new Set()
    for (const theme of await themes.all()) {
      await theme.click()
      const brand = await color(page, 'var(--q-color-brand)')
      brands.add(brand)
      await expect(button).toHaveCSS('background-color', brand)
      await expect(card).toHaveCSS('background-color', await color(page, 'var(--q-color-surface-raised)'))
      // Glass surfaces are see-through; dialogs and menus must not be.
      expect(await color(page, 'var(--popover)')).not.toMatch(/\/|rgba/)
    }
    expect(brands.size).toBe(5)
  }

  // The choice is stored, and .dark is set again on a fresh load.
  await page.reload()
  await expect(html).toHaveClass('dark')
})

test('Basecoat components work after an in-app navigation', async ({ page }) => {
  await page.goto('add-ons')
  await page.getByRole('link', { name: 'Components' }).click()
  await expect(page).toHaveURL('./')

  await page.getByRole('tab', { name: 'Region' }).click()
  await expect(page.getByRole('textbox', { name: 'Name' })).toBeHidden()
  await page.locator('#region-trigger').click()
  await expect(page.locator('.card', { has: page.locator('.select') })).toHaveCSS('overflow', 'visible')  // not cut off
  await page.getByRole('option', { name: 'Africa (Cape Town)' }).click()
  await expect(page.locator('input[name="region"]')).toHaveValue('af')

  await page.getByRole('button', { name: 'Delete project' }).click()
  // The <dialog> itself has no size: Basecoat positions the box inside it.
  const title = page.getByRole('heading', { name: 'Delete this project?' })
  await expect(title).toBeVisible()
  await page.getByRole('button', { name: 'Delete', exact: true }).click()
  await expect(title).toBeHidden()
  await expect(page.locator('#toaster')).toContainText('Project deleted')
})

test('the stepper steps, finishes with a toast and starts again', async ({ page }) => {
  await page.goto('./')
  await page.getByRole('link', { name: 'Add-ons' }).click()
  const step = page.locator('.stepper [aria-current="step"]')
  await expect(step).toContainText('Sender')

  await page.getByRole('button', { name: 'Next' }).click()
  await expect(page.getByRole('textbox', { name: 'Recipient' })).toBeVisible()
  await expect(page.getByRole('textbox', { name: 'Sender' })).toBeHidden()
  await page.getByRole('button', { name: 'Back' }).click()
  await expect(step).toContainText('Sender')

  await page.getByRole('button', { name: 'Next' }).click()
  await page.getByRole('button', { name: 'Next' }).click()
  await page.getByRole('button', { name: 'Create shipment' }).click()
  await expect(page.locator('#toaster')).toContainText('Shipment created')
  await expect(step).toContainText('Sender')
})

test('the AI page answers, asks for approval and shows typed text as text', async ({ page }) => {
  await page.goto('./')
  await page.getByRole('link', { name: 'AI' }).click()
  await expect(page.getByRole('link', { name: 'AI' })).toHaveAttribute('aria-current', 'page')
  const log = page.getByRole('log', { name: 'Conversation' })

  await log.getByRole('button', { name: 'Approve' }).click()
  await expect(log).toContainText('Approved: DL-2043 is rebooked')
  await expect(log.getByRole('button', { name: 'Approve' })).toHaveCount(0)

  await page.getByRole('button', { name: 'What is at risk today?' }).click()
  await expect(log).toContainText('Thinking')
  await expect(log).toContainText('DL-2052 is at risk at 55%.')
  await expect(log).toHaveAttribute('aria-busy', 'false')

  const field = page.getByRole('textbox', { name: 'Message' })
  await field.fill('<b>hello</b>')
  await field.press('Enter')
  await expect(field).toHaveValue('')
  await expect(log).toContainText('<b>hello</b>')
  await expect(log).toContainText('I only know the suggested questions.')
  await expect(log).toContainText('Approved: DL-2043 is rebooked')
})

test('a deep link renders, and an unknown path renders not-found', async ({ page }) => {
  await page.goto('add-ons')
  await expect(page.getByRole('heading', { level: 1, name: 'Add-ons' })).toBeVisible()
  await expect(page.getByRole('link', { name: 'Add-ons' })).toHaveAttribute('aria-current', 'page')
  await page.goto('nowhere')
  await expect(page.getByRole('heading', { name: 'Page not found' })).toBeVisible()
})
