import { expect, test, type Page } from '@playwright/test';
import { login } from './helpers';

/**
 * Serves the dev server under `base` the way the container's web server does: the prefix is stripped
 * before the request reaches the app, and `<base href>` in index.html names the prefix. The router
 * basename is derived from that element (src/main.tsx), so this exercises the same code path.
 */
async function serveUnder(page: Page, base: string) {
  await page.route(
    (url) => url.pathname.startsWith(base) || url.pathname === base.replace(/\/$/, ''),
    async (route) => {
      const real = new URL(route.request().url());
      real.pathname = '/' + real.pathname.slice(base.length);
      const response = await route.fetch({ url: real.href });
      if (route.request().resourceType() !== 'document') return route.fulfill({ response });
      const html = (await response.text()).replace('<base href="/"', `<base href="${base}"`);
      return route.fulfill({ response, body: html });
    },
  );
}

for (const base of ['/client/', '/a/b/']) {
  test(`${base} lands in the site library`, async ({ page }) => {
    await serveUnder(page, base);
    await login(page, undefined, base);
    await expect(page).toHaveURL(`${base}browse/lib`);
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Demo Site');
  });
}

test('a deep link under a sub-path loads', async ({ page }) => {
  await serveUnder(page, '/client/');
  await login(page, undefined, '/client/document/report');
  await expect(page).toHaveURL('/client/document/report');
  await expect(page.getByRole('main').getByRole('heading', { level: 1 })).toHaveText('report.pdf');
});
