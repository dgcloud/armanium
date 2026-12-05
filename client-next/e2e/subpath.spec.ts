import { expect, test } from '@playwright/test';
import { login, serveUnder } from './helpers';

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
