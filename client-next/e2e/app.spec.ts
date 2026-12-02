import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';

const API = '/alfresco/api/-default-/public';
const json = (body: unknown, status = 200) => ({
  status,
  contentType: 'application/json',
  body: JSON.stringify(body),
});

// The whole Alfresco backend is mocked, so these tests need no running repository.
async function mockBackend(page: Page, state = { expired: false }) {
  await page.route(
    (url) => url.pathname.startsWith('/alfresco/'),
    (route) => {
      const { pathname } = new URL(route.request().url());
      if (state.expired) return route.fulfill(json({ error: { statusCode: 401 } }, 401));
      const method = route.request().method();
      if (pathname === `${API}/authentication/versions/1/tickets` && method === 'POST') {
        const { password } = route.request().postDataJSON() as { password: string };
        return route.fulfill(
          password === 'admin'
            ? json({ entry: { id: 'TICKET_test', userId: 'admin' } }, 201)
            : json({ error: { statusCode: 403 } }, 403),
        );
      }
      if (pathname.endsWith('/tickets/-me-')) {
        return route.fulfill(method === 'DELETE' ? { status: 204 } : json({ entry: { id: 'TICKET_test' } }));
      }
      if (pathname.endsWith('/people/-me-')) {
        return route.fulfill(json({ entry: { id: 'admin', displayName: 'Administrator', email: 'a@example.com' } }));
      }
      return route.fulfill(json({ error: { statusCode: 404 } }, 404));
    },
  );
}

async function login(page: Page, state?: { expired: boolean }) {
  await mockBackend(page, state);
  await page.goto('/');
  await page.getByLabel('Username').fill('admin');
  await page.getByLabel('Password').fill('admin');
  await page.getByRole('button', { name: 'Sign in' }).click();
  await expect(page.getByRole('banner')).toBeVisible();
}

const axe = (page: Page) => new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze();

test('login page has no axe violations', async ({ page }) => {
  await mockBackend(page);
  await page.goto('/');
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  expect((await axe(page)).violations).toEqual([]);
});

test('wrong credentials show an alert', async ({ page }) => {
  await mockBackend(page);
  await page.goto('/');
  await page.getByLabel('Username').fill('admin');
  await page.getByLabel('Password').fill('nope');
  await page.getByRole('button', { name: 'Sign in' }).click();
  await expect(page.getByRole('alert')).toHaveText('Wrong username or password.');
});

test('logging in shows the shell without axe violations', async ({ page }) => {
  await login(page);
  await expect(page.getByRole('main')).toBeVisible();
  await expect(page.getByRole('banner')).toContainText('Administrator');
  expect((await axe(page)).violations).toEqual([]);
});

test('keyboard resizing the left separator changes aria-valuenow by 16', async ({ page }) => {
  await login(page);
  const separator = page.getByRole('separator', { name: 'Resize Browse' });
  const before = Number(await separator.getAttribute('aria-valuenow'));
  await separator.focus();
  await page.keyboard.press('ArrowRight');
  await expect(separator).toHaveAttribute('aria-valuenow', String(before + 16));
});

test('switching language changes html lang and a visible label', async ({ page }) => {
  await login(page);
  await expect(page.locator('html')).toHaveAttribute('lang', 'en');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Browse');
  await page.getByRole('radio', { name: 'Svenska' }).click();
  await expect(page.locator('html')).toHaveAttribute('lang', 'sv');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Bläddra');
});

test('search navigates and logout returns to the login page', async ({ page }) => {
  await login(page);
  await page.getByRole('searchbox', { name: 'Search all sites' }).fill('annual report');
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL(/\/search\?q=annual%20report$/);
  await page.getByRole('button', { name: 'Log out' }).click();
  await expect(page.getByRole('button', { name: 'Sign in' })).toBeVisible();
});

test('a 401 from any API call clears the session and shows the login page', async ({ page }) => {
  const state = { expired: false };
  await login(page, state);
  expect(await page.evaluate(() => localStorage.getItem('acn.ticket'))).toBeTruthy();
  state.expired = true;
  // No M0 user action makes an authenticated call, so call the app's own api module directly.
  await page.evaluate(async () => {
    const { apis } = await import('/src/core/api/client.ts');
    await apis.people.getPerson('-me-').catch(() => undefined);
  });
  await expect(page.getByRole('button', { name: 'Sign in' })).toBeVisible();
  expect(await page.evaluate(() => localStorage.getItem('acn.ticket'))).toBeNull();
});

test('customer theme.css overrides theme tokens regardless of load order', async ({ page }) => {
  await page.route('**/theme.css', (route) =>
    route.fulfill({ contentType: 'text/css', body: ':root{--header-bg:#003300}' }),
  );
  await login(page);
  await expect(page.getByRole('banner')).toHaveCSS('background-color', 'rgb(0, 51, 0)');
});

test('hiding and showing a side panel keeps keyboard focus on the toggle button', async ({ page }) => {
  await login(page);
  await expect(page.locator('body')).toBeFocused(); // initial render must not steal focus
  const hide = page.getByRole('button', { name: 'Hide Browse' });
  await hide.focus();
  await page.keyboard.press('Enter');
  const show = page.getByRole('button', { name: 'Show Browse' });
  await expect(show).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('button', { name: 'Hide Browse' })).toBeFocused();
});

test('language buttons: accessible name starts with the visible text and axe does not flag them', async ({ page }) => {
  await login(page);
  const sv = page.getByRole('radio', { name: 'SV' });
  await expect(sv).toHaveText(/^SV/);
  await expect(sv).toContainText('Svenska');
  const results = await axe(page);
  const ids = [...results.violations, ...results.incomplete].map((r) => r.id);
  expect(ids).not.toContain('label-content-name-mismatch');
});
