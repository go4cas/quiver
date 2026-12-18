import { test, expect } from '@playwright/test'

// The search page keeps its term in ?q= (TECH-SPEC C-90): typing replaces the
// history entry through useDebounce, and a query-only navigation keeps the page
// mounted, so the input keeps focus.

test('typing filters the team, updates the URL and keeps focus', async ({ page }) => {
  await page.goto('search')
  const box = page.getByRole('searchbox', { name: 'Search the team' })
  await expect(page.getByTestId('search-summary')).toHaveText('All 3 members.')

  await box.click()
  await box.pressSequentially('supp', { delay: 60 })
  await expect(page).toHaveURL('search?q=supp')
  await expect(box).toBeFocused()
  await expect(box).toHaveValue('supp')
  await expect(page.getByTestId('search-summary')).toHaveText('2 of 3 members match “supp”.')
  await expect(page.locator('main').getByText('Alice Nkosi')).toBeVisible()
  await expect(page.locator('main').getByText('Charlie Adams')).toHaveCount(0)

  await box.pressSequentially('ort manager', { delay: 60 })
  await expect(page).toHaveURL('search?q=support%20manager')
  await expect(box).toBeFocused()
  await expect(page.locator('main').getByText('Bob Jacobs')).toBeVisible()
  await expect(page.locator('main').getByText('Alice Nkosi')).toHaveCount(0)
  await expect(page).toHaveTitle('Search: support manager')
})

test('clearing the box shows everyone and drops the query', async ({ page }) => {
  await page.goto('search?q=platform')
  const box = page.getByRole('searchbox', { name: 'Search the team' })
  await expect(box).toHaveValue('platform')
  await box.fill('')
  await expect(page).toHaveURL('search')
  await expect(page.getByTestId('search-summary')).toHaveText('All 3 members.')
})

test('a reload restores the filter', async ({ page }) => {
  await page.goto('search')
  await page.getByRole('searchbox', { name: 'Search the team' }).fill('platform')
  await expect(page).toHaveURL('search?q=platform')
  await page.reload()
  await expect(page.getByRole('searchbox', { name: 'Search the team' })).toHaveValue('platform')
  await expect(page.getByTestId('search-summary')).toHaveText('1 of 3 members match “platform”.')
  await expect(page.locator('main').getByText('Charlie Adams')).toBeVisible()
})

test('Back goes to the page before search, not to each keystroke', async ({ page }) => {
  await page.goto('users')
  await page.getByRole('link', { name: 'Search' }).click()
  await expect(page).toHaveURL('search')
  const box = page.getByRole('searchbox', { name: 'Search the team' })
  await box.pressSequentially('al', { delay: 60 })
  await expect(page).toHaveURL('search?q=al')
  await box.pressSequentially('ice', { delay: 400 })
  await expect(page).toHaveURL('search?q=alice')
  await page.goBack()
  await expect(page).toHaveURL('users')
  await expect(page.getByRole('heading', { name: /Team\s+3/ })).toBeVisible()
})

test('no match shows a message, and the Search link clears the term', async ({ page }) => {
  await page.goto('search?q=zebra')
  await expect(page.getByText('Nobody on the team matches “zebra”.')).toBeVisible()
  await page.getByRole('link', { name: 'Search' }).click()
  await expect(page).toHaveURL('search')
  await expect(page.getByRole('searchbox', { name: 'Search the team' })).toHaveValue('')
  await expect(page.getByTestId('search-summary')).toHaveText('All 3 members.')
})
