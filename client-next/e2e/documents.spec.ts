import { expect, test, type Page } from '@playwright/test';
import { axe, login } from './helpers';

// Dates are formatted in the viewer's time zone and language; pin both.
test.use({ timezoneId: 'UTC', locale: 'en-US' });

const table = (page: Page) => page.getByRole('grid', { name: 'Documents' }).and(page.locator('table'));
const cards = (page: Page) => page.locator('.doc-grid');
const rowNames = (page: Page) => table(page).getByRole('row').getByRole('rowheader').locator('.doc-name-text');
// The right panel; its name is translated, and it is the only complementary landmark.
const details = (page: Page) => page.getByRole('complementary');
const childrenOf = (id: string, kind: 'isFile' | 'isFolder') => (r: import('@playwright/test').Request) => {
  const url = new URL(r.url());
  return url.pathname.endsWith(`/nodes/${id}/children`) && url.searchParams.get('where') === `(${kind}=true)`;
};

test('folders and documents of the folder render', async ({ page }) => {
  await login(page);
  await expect(page).toHaveURL(/\/browse\/lib$/);
  const main = page.getByRole('main');
  const folders = main.getByRole('region', { name: /^Folders/ });
  await expect(folders.getByRole('link')).toHaveText(['Alpha', 'Beta', 'Big']);
  await expect(folders.getByRole('link', { name: 'Alpha' })).toHaveAttribute('href', /\/browse\/alpha$/);
  await expect(rowNames(page)).toHaveText(['budget.xlsx', 'deck.pptx', 'minutes.docx', 'photo.png', 'report.pdf']);
  // The first column holds the checkboxes ("Select all" is the header checkbox's name, not text).
  await expect(table(page).getByRole('columnheader')).toHaveText(['', 'Type', 'Name', 'Modified', 'Version', 'Size', 'Actions']);

  const report = table(page).getByRole('row', { name: /report\.pdf/ });
  await expect(report.getByRole('rowheader')).toContainText('Annual report');
  await expect(report).toContainText('PDF');
  await expect(report).toContainText('Mar 5, 2024, 2:07 PM');
  await expect(report).toContainText('Ann Author');
  await expect(report).toContainText('1.2');
  await expect(report).toContainText('2 MB');
  // The lock is text, not only an icon or a colour.
  await expect(table(page).getByRole('row', { name: /minutes\.docx/ })).toContainText('Locked');
  await expect(report).not.toContainText('Locked');
  // Folders are not documents.
  await expect(page.getByRole('row', { name: /Alpha/ })).toHaveCount(0);

  await folders.getByRole('link', { name: 'Alpha' }).click();
  await expect(page).toHaveURL(/\/browse\/alpha$/);
});

test('an empty folder says so', async ({ page }) => {
  await login(page, undefined, '/browse/beta');
  await expect(page.getByRole('main').getByRole('status').filter({ hasText: 'empty' })).toHaveText('This folder is empty.');
});

test('a failing list shows an alert', async ({ page }) => {
  await login(page);
  await page.route(/\/nodes\/alpha\/children/, (route) => route.fulfill({ status: 500, body: '{}' }));
  await page.goto('/browse/alpha');
  await expect(page.getByRole('alert')).toHaveText('Could not load this. Try again later.');
});

test('the sort control re-requests with the matching orderBy and is remembered', async ({ page }) => {
  await login(page);
  const sort = page.getByLabel('Sort by');
  await expect(sort).toHaveValue('name:asc');

  let request = page.waitForRequest((r) => childrenOf('lib', 'isFile')(r) && new URL(r.url()).searchParams.get('orderBy') === 'modifiedAt DESC');
  await sort.selectOption('Modified, newest first');
  await request;
  await expect(rowNames(page)).toHaveText(['budget.xlsx', 'deck.pptx', 'report.pdf', 'minutes.docx', 'photo.png']);

  // Folders have no size, so they are sorted by name instead.
  const orderBy = (id: string, kind: 'isFile' | 'isFolder', value: string) => (r: import('@playwright/test').Request) =>
    childrenOf(id, kind)(r) && new URL(r.url()).searchParams.get('orderBy') === value;
  const requests = Promise.all([
    page.waitForRequest(orderBy('lib', 'isFile', 'sizeInBytes DESC')),
    page.waitForRequest(orderBy('lib', 'isFolder', 'name DESC')),
  ]);
  await sort.selectOption('Size, largest first');
  await requests;
  await expect(rowNames(page)).toHaveText(['report.pdf', 'deck.pptx', 'minutes.docx', 'budget.xlsx', 'photo.png']);

  request = page.waitForRequest((r) => childrenOf('lib', 'isFile')(r) && new URL(r.url()).searchParams.get('orderBy') === 'name DESC');
  await sort.selectOption('Name, Z–A');
  await request;
  await expect(rowNames(page)).toHaveText(['report.pdf', 'photo.png', 'minutes.docx', 'deck.pptx', 'budget.xlsx']);

  await page.reload();
  await expect(page.getByLabel('Sort by')).toHaveValue('name:desc');
  await expect(rowNames(page)).toHaveText(['report.pdf', 'photo.png', 'minutes.docx', 'deck.pptx', 'budget.xlsx']);
});

test('the list/grid switch exposes its state, persists and shows thumbnails with a fallback', async ({ page }) => {
  await login(page);
  const list = page.getByRole('button', { name: 'List view' });
  const grid = page.getByRole('button', { name: 'Grid view' });
  await expect(list).toHaveAttribute('aria-pressed', 'true');
  await expect(grid).toHaveAttribute('aria-pressed', 'false');
  await grid.click();
  await expect(grid).toHaveAttribute('aria-pressed', 'true');
  await expect(list).toHaveAttribute('aria-pressed', 'false');
  await expect(table(page)).toHaveCount(0);
  await expect(cards(page).getByRole('row')).toHaveCount(5);

  await page.reload();
  await expect(page.getByRole('button', { name: 'Grid view' })).toHaveAttribute('aria-pressed', 'true');
  await expect(cards(page).getByRole('row')).toHaveCount(5);
  // Pressing the active button does not turn it off.
  await page.getByRole('button', { name: 'Grid view' }).click();
  await expect(page.getByRole('button', { name: 'Grid view' })).toHaveAttribute('aria-pressed', 'true');

  const photo = cards(page).getByRole('row', { name: /photo\.png/ });
  const img = photo.locator('img');
  await expect(img).toHaveAttribute('src', /\/nodes\/photo\/renditions\/doclib\/content\?attachment=false/);
  await expect(img).toHaveJSProperty('naturalWidth', 1);
  // The others have no rendition: the image is replaced by the file-type chip.
  const report = cards(page).getByRole('row', { name: /report\.pdf/ });
  await expect(report.locator('img')).toHaveCount(0);
  await expect(report.locator('.chip')).toHaveText('PDF');
  await expect(cards(page).getByRole('row', { name: /minutes\.docx/ })).toContainText('Locked');
});

test('selecting a document puts it in the URL and shows its details; a reload restores them', async ({ page }) => {
  await login(page);
  // Nothing selected: the current folder.
  await expect(details(page).getByRole('heading', { level: 3 })).toHaveText('Demo Site');
  await expect(details(page)).toContainText('Folder');

  await table(page).getByRole('row', { name: /report\.pdf/ }).click();
  await expect(page).toHaveURL(/\/browse\/lib\?sel=report$/);
  const expectDetails = async () => {
    const panel = details(page);
    await expect(panel.getByRole('heading', { level: 3 })).toHaveText('report.pdf');
    await expect(panel).toContainText('2 MB · v1.2');
    await expect(panel.getByText('Annual report')).toBeVisible();
    await expect(panel.getByText('Draft for review')).toBeVisible();
    await expect(panel.getByText('Mar 5, 2024, 2:07 PM, Ann Author')).toBeVisible();
    await expect(panel.getByText('Jan 1, 2024, 12:00 AM, Administrator')).toBeVisible();
    await expect(panel.getByText('application/pdf')).toBeVisible();
    await expect(panel.getByRole('term').filter({ hasText: 'Location' })).toBeVisible();
    await expect(panel.getByText('Demo Site')).toBeVisible();
    // The current row is marked, not checked: aria-selected is the checkbox selection.
    await expect(table(page).getByRole('row', { name: /report\.pdf/ })).toHaveAttribute('data-current', 'true');
    await expect(table(page).getByRole('row', { name: /report\.pdf/ })).toHaveAttribute('aria-selected', 'false');
  };
  await expectDetails();

  await page.reload();
  await expectDetails();

  // Back and forward keep the selection in the URL.
  await page.getByRole('link', { name: 'Alpha' }).first().click();
  await expect(page).toHaveURL(/\/browse\/alpha$/);
  await page.goBack();
  await expect(page).toHaveURL(/\/browse\/lib\?sel=report$/);
  await expectDetails();
});

test('a selection that does not exist shows a message and the list stays usable', async ({ page }) => {
  await login(page, undefined, '/browse/lib?sel=gone');
  await expect(details(page)).toContainText('The selected document does not exist, or you do not have access to it.');
  await expect(details(page).getByRole('heading', { level: 3 })).toHaveText('Demo Site');
  await table(page).getByRole('row', { name: /budget\.xlsx/ }).click();
  await expect(page).toHaveURL(/\?sel=budget$/);
  await expect(details(page).getByRole('heading', { level: 3 })).toHaveText('budget.xlsx');
});

test('the favourite toggle sends add/remove and updates aria-pressed and its label', async ({ page }) => {
  await login(page, undefined, '/browse/lib?sel=report');
  const add = details(page).getByRole('button', { name: 'Add to favourites' });
  await expect(add).toHaveAttribute('aria-pressed', 'false');
  const post = page.waitForRequest((r) => r.method() === 'POST' && r.url().endsWith('/people/-me-/favorites'));
  await add.click();
  expect((await post).postDataJSON()).toEqual({ target: { file: { guid: 'report' } } });
  const remove = details(page).getByRole('button', { name: 'Remove from favourites' });
  await expect(remove).toHaveAttribute('aria-pressed', 'true');

  const del = page.waitForRequest((r) => r.method() === 'DELETE' && r.url().endsWith('/people/-me-/favorites/report'));
  await remove.click();
  await del;
  await expect(details(page).getByRole('button', { name: 'Add to favourites' })).toHaveAttribute('aria-pressed', 'false');
});

test('a failing favourite request shows an alert', async ({ page }) => {
  await login(page, undefined, '/browse/lib?sel=report');
  await page.route(/\/people\/-me-\/favorites$/, (route) =>
    route.request().method() === 'POST' ? route.fulfill({ status: 500, body: '{}' }) : route.fallback(),
  );
  await details(page).getByRole('button', { name: 'Add to favourites' }).click();
  await expect(page.getByRole('alert')).toContainText('Could not update the favourite');
  await expect(details(page).getByRole('button', { name: 'Add to favourites' })).toHaveAttribute('aria-pressed', 'false');
});

test('the row action (double-click) and View open the document view', async ({ page }) => {
  await login(page);
  await table(page).getByRole('row', { name: /report\.pdf/ }).dblclick();
  await expect(page).toHaveURL(/\/document\/report$/);
  await page.goBack();
  await expect(page).toHaveURL(/\/browse\/lib\?sel=report$/);
  await details(page).getByRole('link', { name: 'View' }).click();
  await expect(page).toHaveURL(/\/document\/report$/);
});

test('Download links to the content as an attachment; folders get no document actions', async ({ page }) => {
  await login(page, undefined, '/browse/lib?sel=report');
  const actions = details(page).getByRole('list', { name: 'Document actions' });
  await expect(actions.getByRole('link')).toHaveText(['View', 'Download']);
  await expect(actions.getByRole('link', { name: 'View' })).toHaveAttribute('href', /\/document\/report$/);
  await expect(actions.getByRole('link', { name: 'Download' })).toHaveAttribute(
    'href',
    /\/alfresco\/api\/-default-\/public\/alfresco\/versions\/1\/nodes\/report\/content\?attachment=true&alf_ticket=TICKET_test$/,
  );
  await page.goto('/browse/lib?sel=alpha');
  await expect(details(page).getByRole('heading', { level: 3 })).toHaveText('Alpha');
  await expect(details(page).getByRole('list', { name: 'Document actions' })).toHaveCount(0);
});

test('"Show more" loads the next page of documents and of folders and announces the count', async ({ page }) => {
  await login(page, undefined, '/browse/alpha-deep');
  await expect(rowNames(page)).toHaveCount(50);
  const status = page.getByRole('main').getByRole('status').filter({ hasText: 'Showing' });
  await expect(status).toHaveText('Showing 50 of 60');
  const more = page.getByRole('button', { name: 'Show more' });
  const request = page.waitForRequest((r) => childrenOf('alpha-deep', 'isFile')(r) && new URL(r.url()).searchParams.get('skipCount') === '50');
  await more.click();
  await request;
  await expect(rowNames(page)).toHaveCount(60);
  await expect(status).toHaveText('Showing 60 of 60');
  await expect(more).toHaveCount(0);
  await expect(status).toBeFocused();

  await page.goto('/browse/big');
  const folderLinks = page.getByRole('region', { name: /^Folders/ }).getByRole('link');
  await expect(folderLinks).toHaveCount(50);
  await page.getByRole('button', { name: 'Show more' }).click();
  await expect(folderLinks).toHaveCount(60);
});

test('keyboard: arrow to a row, it is selected, Enter opens the document', async ({ page }) => {
  await login(page);
  await table(page).getByRole('row', { name: /budget\.xlsx/ }).focus();
  await page.keyboard.press('ArrowDown');
  await expect(table(page).getByRole('row', { name: /deck\.pptx/ })).toBeFocused();
  await expect(page).toHaveURL(/\?sel=deck$/);
  await expect(details(page).getByRole('heading', { level: 3 })).toHaveText('deck.pptx');
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL(/\/document\/deck$/);
});

test('keyboard in the grid: arrows move between cards, Enter opens', async ({ page }) => {
  await login(page);
  await page.getByRole('button', { name: 'Grid view' }).click();
  await cards(page).getByRole('row', { name: /budget\.xlsx/ }).focus();
  await page.keyboard.press('ArrowRight');
  await expect(cards(page).getByRole('row', { name: /deck\.pptx/ })).toBeFocused();
  await expect(page).toHaveURL(/\?sel=deck$/);
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL(/\/document\/deck$/);
});

test('switching language re-renders rows and cards: dates, sizes and "Locked"', async ({ page }) => {
  await login(page);
  // The table's name is translated too.
  const table = (page: Page) => page.locator('table.doc-table');
  const report = table(page).getByRole('row', { name: /report\.pdf/ });
  const minutes = table(page).getByRole('row', { name: /minutes\.docx/ });
  await expect(report).toContainText('Mar 5, 2024, 2:07 PM');
  await expect(minutes).toContainText('Locked');
  const deck = table(page).getByRole('row', { name: /deck\.pptx/ });
  await expect(deck).toContainText('1.5 MB');
  await page.getByRole('radio', { name: 'Svenska' }).click();
  await expect(deck).toContainText('1,5 MB');
  await expect(report).toContainText('5 mars 2024 14:07');
  await expect(report).not.toContainText('Mar 5');
  // A lock only (not a check-out) is "Låst" (M3b).
  await expect(minutes).toContainText('Låst');
  await expect(table(page).getByRole('columnheader')).toHaveText(['', 'Typ', 'Namn', 'Ändrad', 'Version', 'Storlek', 'Åtgärder']);

  await page.getByRole('button', { name: 'Rutnät' }).click();
  const card = cards(page).getByRole('row', { name: /minutes\.docx/ });
  await expect(card).toContainText('Låst');
  await page.getByRole('radio', { name: 'English' }).click();
  await expect(card).toContainText('Locked');
  await page.getByRole('button', { name: 'List view' }).click();
  await expect(report).toContainText('Mar 5, 2024, 2:07 PM');
});

for (const language of ['en', 'sv'] as const) {
  test.describe(`axe, ${language}`, () => {
    const prepare = async (page: Page, path = '/') => {
      await login(page, undefined, path);
      if (language === 'sv') await page.getByRole('radio', { name: 'Svenska' }).click();
      await expect(page.locator('html')).toHaveAttribute('lang', language);
      await expect(page.locator('.doc-table, .doc-grid')).toBeVisible();
    };
    const clean = async (page: Page) => expect((await axe(page)).violations).toEqual([]);

    test('list view (PDF, Word, Excel, PowerPoint and image chips, a lock)', async ({ page }) => {
      await prepare(page);
      await clean(page);
    });
    test('list view with the generic chip', async ({ page }) => {
      await prepare(page, '/browse/alpha-deep');
      await expect(page.locator('.chip-generic').first()).toBeVisible();
      await clean(page);
    });
    test('grid view, a card selected', async ({ page }) => {
      await prepare(page, '/browse/lib?sel=minutes');
      await page.getByRole('button', { name: language === 'sv' ? 'Rutnät' : 'Grid view' }).click();
      await expect(cards(page)).toBeVisible();
      await expect(cards(page).locator('img')).toHaveCount(1);
      await clean(page);
    });
    test('a locked document selected, details panel', async ({ page }) => {
      await prepare(page, '/browse/lib?sel=minutes');
      await expect(details(page).locator('h3')).toHaveText('minutes.docx');
      await clean(page);
    });
    test('a PDF selected, favourited', async ({ page }) => {
      await prepare(page, '/browse/lib?sel=report');
      await details(page).getByRole('button', { name: language === 'sv' ? 'Lägg till som favorit' : 'Add to favourites' }).click();
      await expect(details(page).getByRole('button', { pressed: true })).toBeVisible();
      await clean(page);
    });
  });
}
