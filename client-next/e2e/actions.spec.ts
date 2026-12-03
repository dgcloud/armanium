import { expect, test, type Locator, type Page } from '@playwright/test';
import { axe, login, mockBackend, signIn, type MockNode, type MockState } from './helpers';

const main = (page: Page) => page.getByRole('main');
const table = (page: Page) => page.locator('table.doc-table');
const row = (page: Page, name: string) => table(page).getByRole('row', { name: new RegExp(name.replace('.', '\\.')) });
const rowNames = (page: Page) => table(page).getByRole('rowheader').locator('.doc-name-text');
const folderCards = (page: Page) => main(page).getByRole('region', { name: /^Folders/ }).getByRole('link');
const details = (page: Page) => page.getByRole('complementary');
const tree = (page: Page) => page.getByRole('tree', { name: 'Folders' });
const notices = (page: Page) => page.getByRole('region', { name: 'Notifications' });
const more = (page: Page, name: string) => page.getByRole('button', { name: `More actions for ${name}`, exact: true });
const createButton = (page: Page) => main(page).getByRole('button', { name: 'Create' });
const dialog = (page: Page) => page.getByRole('dialog').or(page.getByRole('alertdialog'));
const menuItems = (page: Page) => page.getByRole('menu').getByRole('menuitem');
const nameField = (page: Page) => dialog(page).getByRole('textbox', { name: 'Name' });

const state = (extra: Partial<MockState> = {}): MockState => ({ expired: false, ...extra });
const node = (s: MockState, id: string) => s.nodes!.find((n) => n.id === id)!;
const writes = (s: MockState) => s.writes!.map((w) => `${w.method} ${w.path}`);

async function openMenu(page: Page, name: string) {
  await more(page, name).click();
  await expect(page.getByRole('menu')).toBeVisible();
}

/** Presses Tab until `target` has focus (keyboard-only paths). */
async function tabTo(page: Page, target: Locator, max = 40) {
  for (let i = 0; i < max; i++) {
    if (await target.evaluate((el) => el === document.activeElement)) return;
    await page.keyboard.press('Tab');
  }
  await expect(target).toBeFocused();
}

test.describe('what a user may do decides what is offered', () => {
  test('a consumer sees no write action in toolbar, row menus, cards or panels', async ({ page }) => {
    const s = state();
    await mockBackend(page, s);
    const listed = page.waitForRequest((r) => r.url().includes('/nodes/lib/children') && r.url().includes('allowableOperations'));
    await page.goto('/browse/lib');
    await signIn(page, 'rita');
    await listed;
    await expect(rowNames(page)).toHaveCount(5);
    await expect(createButton(page)).toHaveCount(0);
    // Of a folder's actions, a reader may only download it as a zip.
    await expect(folderCards(page)).toHaveText(['Alpha', 'Beta', 'Big']);
    await openMenu(page, 'Alpha');
    await expect(menuItems(page)).toHaveText(['Download as zip']);
    await page.keyboard.press('Escape');
    await openMenu(page, 'report.pdf');
    await expect(menuItems(page)).toHaveText(['View', 'Download']);
    await page.keyboard.press('Escape');
    // The current folder in the panel, then a document.
    await expect(details(page).getByRole('list', { name: 'Folder actions' })).toHaveCount(0);
    await row(page, 'report.pdf').click();
    const actions = details(page).getByRole('list', { name: 'Document actions' });
    await expect(actions.getByRole('link')).toHaveText(['View', 'Download']);
    await expect(actions.getByRole('button')).toHaveCount(0);
    await page.goto('/document/report');
    await expect(details(page).getByRole('list', { name: 'Document actions' }).getByRole('listitem')).toHaveText(['Download']);
    await page.goto('/search?q=report&sel=report');
    await expect(details(page).getByRole('heading', { level: 3 })).toHaveText('report.pdf');
    await expect(details(page).getByRole('button', { name: /Rename|Delete/ })).toHaveCount(0);
    expect(s.writes).toEqual([]);
  });

  test('mixed permissions in one folder: each row offers exactly what the repository allows', async ({ page }) => {
    const s = state({ ops: { lib: ['update'], report: ['update'], deck: ['delete'], budget: [], alpha: ['update', 'create'], beta: [] } });
    await login(page, s, '/browse/lib');
    await expect(rowNames(page)).toHaveCount(5);
    // No create permission in the folder shown: no Create menu.
    await expect(createButton(page)).toHaveCount(0);
    const offered = async (name: string) => {
      await openMenu(page, name);
      const items = await menuItems(page).allTextContents();
      await page.keyboard.press('Escape');
      await expect(page.getByRole('menu')).toHaveCount(0);
      return items;
    };
    // Copy needs nothing on the item itself (only a folder to add to); move needs delete.
    // Check out: any unlocked document the user may change; Unlock: a site manager on another user's lock (M3b).
    expect(await offered('report.pdf')).toEqual(['View', 'Download', 'Rename', 'Upload new version', 'Check out', 'Copy to…']);
    expect(await offered('deck.pptx')).toEqual(['View', 'Download', 'Copy to…', 'Move to…', 'Delete']);
    expect(await offered('budget.xlsx')).toEqual(['View', 'Download', 'Copy to…']);
    // Locked by someone else: permission alone is not enough.
    expect(await offered('minutes.docx')).toEqual(['View', 'Download', 'Unlock', 'Copy to…']);
    expect(await offered('photo.png')).toEqual(['View', 'Download', 'Rename', 'Upload new version', 'Check out', 'Copy to…', 'Move to…', 'Delete']);
    expect(await offered('Alpha')).toEqual(['Download as zip', 'Rename', 'Copy to…']);
    expect(await offered('Big')).toEqual(['Download as zip', 'Rename', 'Copy to…', 'Move to…', 'Delete']);
    expect(await offered('Beta')).toEqual(['Download as zip', 'Copy to…']);

    await page.goto('/browse/lib?sel=minutes');
    await expect(details(page).getByText('Locked')).toBeVisible();
    await expect(details(page).getByRole('button', { name: /Rename|Delete/ })).toHaveCount(0);
    await page.goto('/browse/lib?sel=report');
    await expect(details(page).getByRole('list', { name: 'Document actions' }).getByRole('button')).toHaveText(['Rename', 'Upload new version', 'Check out', 'Copy to…']);
    // The site's document library itself is never renamed or deleted, whatever the server allows.
    s.ops = {};
    await page.goto('/browse/lib');
    await expect(createButton(page)).toBeVisible();
    await expect(details(page).getByRole('heading', { level: 3 })).toHaveText('Demo Site');
    await expect(details(page).getByRole('list', { name: 'Folder actions' })).toHaveCount(0);
  });

  test('the own write lock allows changes; a read-only lock or another owner does not', async ({ page }) => {
    const s = state();
    await login(page, s, '/browse/lib');
    const minutes = node(s, 'minutes');
    minutes.lockOwner = 'admin';
    await page.reload();
    await openMenu(page, 'minutes.docx');
    // The lock owner may always unlock (M3b).
    await expect(menuItems(page)).toHaveText(['View', 'Download', 'Rename', 'Upload new version', 'Unlock', 'Copy to…', 'Move to…', 'Delete']);
    minutes.lockType = 'READ_ONLY_LOCK';
    await page.reload();
    await openMenu(page, 'minutes.docx');
    await expect(menuItems(page)).toHaveText(['View', 'Download', 'Unlock', 'Copy to…']);
  });
});

test.describe('new folder', () => {
  test('by mouse: name, title and description; it appears in the list and the tree and is selected', async ({ page }) => {
    const s = state();
    await login(page, s, '/browse/lib');
    await createButton(page).click();
    await expect(menuItems(page)).toHaveText(['New folder']);
    await menuItems(page).click();
    await expect(dialog(page).getByRole('heading')).toHaveText('New folder');
    await expect(dialog(page)).toContainText('In Demo Site');
    await expect(nameField(page)).toBeFocused();
    await nameField(page).fill('Reports 2024');
    await dialog(page).getByRole('textbox', { name: 'Title' }).fill('Yearly reports');
    await dialog(page).getByRole('textbox', { name: 'Description' }).fill('All of them');
    await dialog(page).getByRole('button', { name: 'Create' }).click();
    await expect(dialog(page)).toHaveCount(0);

    await expect(folderCards(page)).toHaveText(['Alpha', 'Beta', 'Big', /^Reports 2024/]);
    await expect(tree(page).getByRole('treeitem', { name: 'Reports 2024' })).toBeVisible();
    const card = folderCards(page).filter({ hasText: 'Reports 2024' });
    await expect(card).toHaveAttribute('aria-current', 'true');
    await expect(card).toBeFocused();
    await expect(page).toHaveURL(/\?sel=new-/);
    await expect(details(page).getByRole('heading', { level: 3 })).toHaveText('Reports 2024');
    await expect(details(page)).toContainText('Yearly reports');
    await expect(notices(page).getByRole('status')).toHaveText('Folder “Reports 2024” was created.');
    const body = JSON.parse(s.writes![0].body!);
    expect(body).toEqual({ name: 'Reports 2024', nodeType: 'cm:folder', properties: { 'cm:title': 'Yearly reports', 'cm:description': 'All of them' } });
  });

  test('by keyboard: names the repository refuses are explained in the field; Escape closes', async ({ page }) => {
    const s = state();
    await login(page, s, '/browse/lib');
    await main(page).getByRole('heading', { level: 1 }).focus();
    await page.keyboard.press('Tab');
    await expect(createButton(page)).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(menuItems(page).first()).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(nameField(page)).toBeFocused();

    const error = dialog(page).locator('.field-error');
    await page.keyboard.press('Enter');
    await expect(error).toHaveText('Enter a name.');
    await expect(nameField(page)).toHaveAttribute('aria-invalid', 'true');
    await expect(nameField(page)).toBeFocused();
    await page.keyboard.type('a*b');
    await page.keyboard.press('Enter');
    await expect(error).toHaveText('A name cannot contain any of these characters: " * \\ < > ? / : |');
    await page.keyboard.press('ControlOrMeta+a');
    await page.keyboard.type('trail.');
    await page.keyboard.press('Enter');
    await expect(error).toHaveText('A name cannot end with a dot or a space.');
    // Nothing the client can tell is wrong was sent.
    expect(s.writes).toEqual([]);
    // A duplicate (in any letter case) is only known to the server.
    await page.keyboard.press('ControlOrMeta+a');
    await page.keyboard.type('alpha');
    await page.keyboard.press('Enter');
    await expect(error).toHaveText('There is already an item named “alpha” in this folder.');
    await expect(nameField(page)).toBeFocused();
    await expect(dialog(page)).toBeVisible();
    await page.keyboard.press('ControlOrMeta+a');
    await page.keyboard.type('Gamma');
    await expect(error).toHaveCount(0);
    await page.keyboard.press('Enter');
    await expect(dialog(page)).toHaveCount(0);
    await expect(folderCards(page).filter({ hasText: 'Gamma' })).toBeFocused();
    expect(writes(s)).toEqual(['POST /alfresco/api/-default-/public/alfresco/versions/1/nodes/lib/children', 'POST /alfresco/api/-default-/public/alfresco/versions/1/nodes/lib/children']);

    // Escape closes without creating, and focus is back on Create.
    await tabTo(page, createButton(page));
    await page.keyboard.press('Enter');
    await page.keyboard.press('Enter');
    await expect(nameField(page)).toBeFocused();
    await page.keyboard.type('Never');
    await page.keyboard.press('Escape');
    await expect(dialog(page)).toHaveCount(0);
    await expect(createButton(page)).toBeFocused();
    expect(s.writes).toHaveLength(2);
  });
});

test.describe('rename', () => {
  test('by mouse from the row menu: the stem is selected, the extension kept; list and panel update', async ({ page }) => {
    const s = state();
    await login(page, s, '/browse/lib?sel=report');
    await openMenu(page, 'report.pdf');
    await page.getByRole('menuitem', { name: 'Rename' }).click();
    await expect(dialog(page).getByRole('heading')).toHaveText('Rename “report.pdf”');
    await expect(nameField(page)).toHaveValue('report.pdf');
    await expect(nameField(page)).toBeFocused();
    await expect.poll(() => nameField(page).evaluate((el: HTMLInputElement) => [el.selectionStart, el.selectionEnd])).toEqual([0, 6]);
    await page.keyboard.type('annual');
    await expect(nameField(page)).toHaveValue('annual.pdf');
    await dialog(page).getByRole('button', { name: 'Save' }).click();
    await expect(dialog(page)).toHaveCount(0);
    await expect(rowNames(page)).toHaveText(['annual.pdf', 'budget.xlsx', 'deck.pptx', 'minutes.docx', 'photo.png']);
    await expect(details(page).getByRole('heading', { level: 3 })).toHaveText('annual.pdf');
    await expect(notices(page).getByRole('status')).toHaveText('“report.pdf” was renamed to “annual.pdf”.');
    await expect(more(page, 'annual.pdf')).toBeFocused();
    expect(JSON.parse(s.writes![0].body!)).toEqual({ name: 'annual.pdf' });
  });

  test('a folder renamed by keyboard is renamed in the cards, the tree, and the breadcrumbs below it', async ({ page }) => {
    await login(page, state(), '/browse/alpha-deep');
    await expect(main(page).getByRole('navigation', { name: 'Breadcrumb' })).toContainText('Alpha One');
    await main(page).getByRole('navigation', { name: 'Breadcrumb' }).getByRole('link', { name: 'Alpha', exact: true }).click();
    await expect(page).toHaveURL(/\/browse\/alpha$/);
    await expect(tree(page).getByRole('treeitem', { name: 'Alpha One' })).toBeVisible();
    await tabTo(page, more(page, 'Alpha One'));
    await page.keyboard.press('Enter');
    await expect(menuItems(page)).toHaveText(['Download as zip', 'Rename', 'Copy to…', 'Move to…', 'Delete']);
    await page.keyboard.press('ArrowDown');
    await expect(page.getByRole('menuitem', { name: 'Rename' })).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(nameField(page)).toBeFocused();
    // A folder has no extension: the whole name is selected.
    await expect.poll(() => nameField(page).evaluate((el: HTMLInputElement) => [el.selectionStart, el.selectionEnd])).toEqual([0, 9]);
    await page.keyboard.type('Alpha 1');
    await page.keyboard.press('Enter');
    await expect(dialog(page)).toHaveCount(0);
    await expect(folderCards(page)).toHaveText(['Alpha 1']);
    await expect(tree(page).getByRole('treeitem', { name: 'Alpha 1' })).toBeVisible();
    await expect(tree(page).getByRole('treeitem', { name: 'Alpha One' })).toHaveCount(0);
    await expect(more(page, 'Alpha 1')).toBeFocused();
    await page.goBack();
    await expect(page).toHaveURL(/\/browse\/alpha-deep$/);
    await expect(main(page).getByRole('navigation', { name: 'Breadcrumb' }).getByRole('listitem')).toHaveText(['Demo Site', 'Alpha', 'Alpha 1', 'Alpha Deep']);
  });

  test('renaming the folder shown, from the panel, updates its heading and breadcrumb', async ({ page }) => {
    await login(page, state(), '/browse/beta');
    const rename = details(page).getByRole('list', { name: 'Folder actions' }).getByRole('button', { name: 'Rename' });
    await rename.focus();
    await page.keyboard.press('Enter');
    await page.keyboard.type('Beta two');
    await page.keyboard.press('Enter');
    await expect(main(page).getByRole('heading', { level: 1 })).toHaveText('Beta two');
    await expect(main(page).getByRole('navigation', { name: 'Breadcrumb' }).getByRole('listitem')).toHaveText(['Demo Site', 'Beta two']);
    await expect(details(page).getByRole('heading', { level: 3 })).toHaveText('Beta two');
    await expect(tree(page).getByRole('treeitem', { name: 'Beta two' })).toBeVisible();
    await expect(rename).toBeFocused();
  });

  test('renaming the open document updates its page; renaming a hit updates the search results', async ({ page }) => {
    await login(page, state(), '/document/report');
    await details(page).getByRole('button', { name: 'Rename' }).click();
    await nameField(page).fill('summary.pdf');
    await page.keyboard.press('Enter');
    await expect(main(page).getByRole('heading', { level: 1 })).toHaveText('summary.pdf');
    await expect(main(page).getByRole('navigation', { name: 'Breadcrumb' }).getByRole('listitem').last()).toHaveText('summary.pdf');
    await expect(page).toHaveTitle(/^summary\.pdf/);

    await page.goto('/search?q=budget&sel=budget');
    const hits = main(page).getByRole('grid');
    await expect(hits.getByRole('row', { name: /budget\.xlsx/ })).toBeVisible();
    await details(page).getByRole('button', { name: 'Rename' }).click();
    await nameField(page).fill('costs.xlsx');
    await page.keyboard.press('Enter');
    await expect(hits.getByRole('row', { name: /costs\.xlsx/ })).toBeVisible();
    await expect(details(page).getByRole('heading', { level: 3 })).toHaveText('costs.xlsx');
  });

  test('the grid view has the same menu', async ({ page }) => {
    await login(page, state(), '/browse/lib');
    await page.getByRole('button', { name: 'Grid view' }).click();
    await openMenu(page, 'deck.pptx');
    await page.getByRole('menuitem', { name: 'Rename' }).click();
    await page.keyboard.type('slides');
    await page.keyboard.press('Enter');
    await expect(page.locator('.doc-grid').getByRole('row', { name: /slides\.pptx/ })).toBeVisible();
  });
});

test.describe('delete and undo', () => {
  test('by mouse: the selected document goes to the trashcan, focus moves to the next row, Undo restores it', async ({ page }) => {
    const s = state();
    await login(page, s, '/browse/lib?sel=minutes');
    node(s, 'minutes').locked = false;
    await page.reload();
    await openMenu(page, 'minutes.docx');
    await page.getByRole('menuitem', { name: 'Delete' }).click();
    const confirm = page.getByRole('alertdialog');
    await expect(confirm.getByRole('heading')).toHaveText('Delete “minutes.docx”?');
    await expect(confirm).toContainText('The document is moved to the trashcan, where it can be restored from.');
    await expect(confirm.getByRole('button', { name: 'Cancel' })).toBeFocused();
    await confirm.getByRole('button', { name: 'Delete' }).click();
    await expect(confirm).toHaveCount(0);
    await expect(rowNames(page)).toHaveText(['budget.xlsx', 'deck.pptx', 'photo.png', 'report.pdf']);
    await expect(page).toHaveURL(/\/browse\/lib$/);
    await expect(details(page).getByRole('heading', { level: 3 })).toHaveText('Demo Site');
    await expect(row(page, 'photo.png')).toBeFocused();
    const notice = notices(page).getByRole('status');
    await expect(notice).toContainText('“minutes.docx” was moved to the trashcan.');
    expect(writes(s)).toEqual(['DELETE /alfresco/api/-default-/public/alfresco/versions/1/nodes/minutes']);

    await notice.getByRole('button', { name: 'Undo' }).click();
    await expect(notice).toHaveText('“minutes.docx” was restored.');
    await expect(rowNames(page)).toHaveText(['budget.xlsx', 'deck.pptx', 'minutes.docx', 'photo.png', 'report.pdf']);
    await expect(notice.getByRole('button', { name: 'Dismiss' })).toBeFocused();
    expect(s.writes![1]).toEqual({ method: 'POST', path: '/alfresco/api/-default-/public/alfresco/versions/1/deleted-nodes/minutes/restore', body: null });
    await notice.getByRole('button', { name: 'Dismiss' }).click();
    await expect(notice).toBeEmpty();
  });

  test('by keyboard: a folder and its content; the tree updates; Undo by keyboard', async ({ page }) => {
    await login(page, state(), '/browse/lib');
    await expect(tree(page).getByRole('treeitem', { name: 'Alpha' })).toBeVisible();
    await main(page).getByRole('heading', { level: 1 }).focus();
    await tabTo(page, more(page, 'Alpha'));
    await page.keyboard.press('Enter');
    await page.keyboard.press('End');
    await expect(page.getByRole('menuitem', { name: 'Delete' })).toBeFocused();
    await page.keyboard.press('Enter');
    const confirm = page.getByRole('alertdialog');
    await expect(confirm).toContainText('The folder and everything in it are moved to the trashcan, where they can be restored from.');
    await page.keyboard.press('Tab');
    await expect(confirm.getByRole('button', { name: 'Delete' })).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(folderCards(page)).toHaveText(['Beta', 'Big']);
    await expect(tree(page).getByRole('treeitem', { name: 'Alpha' })).toHaveCount(0);
    await expect(folderCards(page).filter({ hasText: 'Beta' })).toBeFocused();

    const undo = notices(page).getByRole('button', { name: 'Undo' });
    await tabTo(page, undo, 60);
    await page.keyboard.press('Enter');
    await expect(folderCards(page)).toHaveText(['Alpha', 'Beta', 'Big']);
    await expect(tree(page).getByRole('treeitem', { name: 'Alpha' })).toBeVisible();
    // Its content came back with it.
    await page.goto('/browse/alpha');
    await expect(folderCards(page)).toHaveText(['Alpha One']);
  });

  test('deleting the open document, or the folder shown, returns to the folder it was in', async ({ page }) => {
    await login(page, state(), '/document/report');
    await details(page).getByRole('button', { name: 'Delete' }).click();
    await page.getByRole('alertdialog').getByRole('button', { name: 'Delete' }).click();
    await expect(page).toHaveURL(/\/browse\/lib$/);
    await expect(main(page).getByRole('heading', { level: 1 })).toHaveText('Demo Site');
    await expect(rowNames(page)).not.toContainText(['report.pdf']);
    await expect(main(page).getByRole('heading', { level: 1 })).toBeFocused();
    await notices(page).getByRole('button', { name: 'Undo' }).click();
    await expect(row(page, 'report.pdf')).toBeVisible();

    await page.goto('/browse/beta');
    await details(page).getByRole('list', { name: 'Folder actions' }).getByRole('button', { name: 'Delete' }).click();
    await page.getByRole('alertdialog').getByRole('button', { name: 'Delete' }).click();
    await expect(page).toHaveURL(/\/browse\/lib$/);
    await expect(folderCards(page)).toHaveText(['Alpha', 'Big']);
  });

  test('Undo that the repository refuses says why', async ({ page }) => {
    const s = state();
    await login(page, s, '/browse/lib');
    await openMenu(page, 'photo.png');
    await page.getByRole('menuitem', { name: 'Delete' }).click();
    await page.getByRole('alertdialog').getByRole('button', { name: 'Delete' }).click();
    await expect(row(page, 'photo.png')).toHaveCount(0);
    // Someone put a document with the same name there meanwhile.
    s.nodes!.push({ id: 'photo2', name: 'photo.png', parentId: 'lib', isFolder: false, mime: 'image/png' } as MockNode);
    await notices(page).getByRole('button', { name: 'Undo' }).click();
    await expect(notices(page).getByRole('alert')).toHaveText('“photo.png” could not be restored: its folder already has an item with that name.');
    await expect(notices(page).getByRole('alert').getByRole('button', { name: 'Dismiss' })).toBeFocused();
  });

  test('dismissing a notice moves focus to the next notice, then to the main content', async ({ page }) => {
    await login(page, state(), '/browse/lib');
    for (const name of ['photo.png', 'deck.pptx']) {
      await openMenu(page, name);
      await page.getByRole('menuitem', { name: 'Delete' }).click();
      await page.getByRole('alertdialog').getByRole('button', { name: 'Delete' }).click();
      await expect(row(page, name)).toHaveCount(0);
      // After a delete, focus goes to a row; wait for it before moving focus on.
      await expect(table(page).locator('tr.doc-row:focus')).toHaveCount(1);
    }
    const dismiss = notices(page).getByRole('button', { name: 'Dismiss' });
    await expect(dismiss).toHaveCount(2);
    await dismiss.first().focus();
    await page.keyboard.press('Enter');
    await expect(dismiss).toHaveCount(1);
    await expect(dismiss).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(dismiss).toHaveCount(0);
    await expect(main(page)).toBeFocused();
  });
});

test.describe('refusals from the repository', () => {
  test('a duplicate name stays in the dialog; permission, lock and deletion meanwhile are reported and refresh the view', async ({ page }) => {
    const s = state();
    await login(page, s, '/browse/lib');
    // Duplicate: the dialog stays open with the reason at the field.
    await openMenu(page, 'report.pdf');
    await page.getByRole('menuitem', { name: 'Rename' }).click();
    await nameField(page).fill('Budget.xlsx');
    await page.keyboard.press('Enter');
    await expect(dialog(page).locator('.field-error')).toHaveText('There is already an item named “Budget.xlsx” in this folder.');
    await expect(nameField(page)).toHaveAttribute('aria-invalid', 'true');
    await page.keyboard.press('Escape');

    // The permission was taken away after the list loaded.
    s.ops = { report: [] };
    await openMenu(page, 'report.pdf');
    await page.getByRole('menuitem', { name: 'Rename' }).click();
    await nameField(page).fill('new.pdf');
    await page.keyboard.press('Enter');
    await expect(dialog(page)).toHaveCount(0);
    await expect(notices(page).getByRole('alert')).toHaveText('You are not allowed to change “report.pdf” (any more). The view has been updated.');
    await openMenu(page, 'report.pdf');
    await expect(menuItems(page)).toHaveText(['View', 'Download', 'Copy to…']);
    await page.keyboard.press('Escape');

    // Locked by someone else meanwhile.
    node(s, 'budget').locked = true;
    await openMenu(page, 'budget.xlsx');
    await page.getByRole('menuitem', { name: 'Delete' }).click();
    await page.getByRole('alertdialog').getByRole('button', { name: 'Delete' }).click();
    await expect(notices(page).getByRole('alert').last()).toHaveText('“budget.xlsx” is locked. The view has been updated.');
    await expect(row(page, 'budget.xlsx')).toContainText('Locked');
    await openMenu(page, 'budget.xlsx');
    // The site manager may unlock another user's lock (M3b); nothing else that changes.
    await expect(menuItems(page)).toHaveText(['View', 'Download', 'Unlock', 'Copy to…']);
    await page.keyboard.press('Escape');

    // Deleted by someone else meanwhile.
    s.nodes!.splice(s.nodes!.indexOf(node(s, 'deck')), 1);
    await openMenu(page, 'deck.pptx');
    await page.getByRole('menuitem', { name: 'Delete' }).click();
    await page.getByRole('alertdialog').getByRole('button', { name: 'Delete' }).click();
    await expect(notices(page).getByRole('alert').last()).toHaveText('“deck.pptx” no longer exists. The view has been updated.');
    await expect(row(page, 'deck.pptx')).toHaveCount(0);
  });

  test('423 Locked is reported as a lock', async ({ page }) => {
    await login(page, state(), '/browse/lib');
    await page.route(/\/nodes\/photo$/, (route) =>
      route.request().method() === 'PUT' ? route.fulfill({ status: 423, contentType: 'application/json', body: '{"error":{"statusCode":423}}' }) : route.fallback(),
    );
    await openMenu(page, 'photo.png');
    await page.getByRole('menuitem', { name: 'Rename' }).click();
    await page.keyboard.type('image');
    await page.keyboard.press('Enter');
    await expect(notices(page).getByRole('alert')).toHaveText('“photo.png” is locked. The view has been updated.');
    await expect(row(page, 'photo.png')).toBeVisible();
  });

  test('a lock inside a folder refuses its delete; the message does not blame someone else', async ({ page }) => {
    // The signed-in user's own read-only lock, on a document inside the folder.
    const s = state({ extraNodes: [{ id: 'held', name: 'held.txt', parentId: 'alpha', isFolder: false, locked: true, lockOwner: 'admin', lockType: 'READ_ONLY_LOCK' }] });
    await login(page, s, '/browse/lib');
    await openMenu(page, 'Alpha');
    await page.getByRole('menuitem', { name: 'Delete' }).click();
    await page.getByRole('alertdialog').getByRole('button', { name: 'Delete' }).click();
    await expect(notices(page).getByRole('alert')).toHaveText('“Alpha” or something in it is locked. The view has been updated.');
    await expect(folderCards(page)).toHaveText(['Alpha', 'Beta', 'Big']);
  });
});

test('Swedish: Skapa, Ny mapp, Byt namn, Ta bort, Ångra', async ({ page }) => {
  await login(page, state(), '/browse/lib');
  await page.getByRole('radio', { name: 'Svenska' }).click();
  await main(page).getByRole('button', { name: 'Skapa' }).click();
  await page.getByRole('menuitem', { name: 'Ny mapp' }).click();
  await expect(dialog(page).getByRole('heading')).toHaveText('Ny mapp');
  await expect(dialog(page)).toContainText('I Demo Site');
  await dialog(page).getByRole('button', { name: 'Skapa' }).click();
  await expect(dialog(page).locator('.field-error')).toHaveText('Ange ett namn.');
  await dialog(page).getByRole('button', { name: 'Avbryt' }).click();

  await page.getByRole('button', { name: 'Fler åtgärder för deck.pptx' }).click();
  await expect(menuItems(page)).toHaveText(['Visa', 'Ladda ner', 'Byt namn', 'Ladda upp ny version', 'Checka ut', 'Kopiera till…', 'Flytta till…', 'Ta bort']);
  await page.getByRole('menuitem', { name: 'Byt namn' }).click();
  await expect(dialog(page).getByRole('heading')).toHaveText('Byt namn på ”deck.pptx”');
  await page.keyboard.type('bilder');
  await dialog(page).getByRole('button', { name: 'Spara' }).click();
  await expect(page.getByRole('region', { name: 'Aviseringar' }).getByRole('status')).toHaveText('”deck.pptx” har bytt namn till ”bilder.pptx”.');

  await page.getByRole('button', { name: 'Fler åtgärder för bilder.pptx' }).click();
  await page.getByRole('menuitem', { name: 'Ta bort' }).click();
  await expect(page.getByRole('alertdialog')).toContainText('Dokumentet flyttas till papperskorgen');
  await page.getByRole('alertdialog').getByRole('button', { name: 'Ta bort' }).click();
  const notice = page.getByRole('region', { name: 'Aviseringar' }).getByRole('status');
  await expect(notice).toContainText('”bilder.pptx” flyttades till papperskorgen.');
  await notice.getByRole('button', { name: 'Ångra' }).click();
  await expect(notice.locator('.notice').last()).toHaveText('”bilder.pptx” återställdes.');
  await expect(notice.locator('.notice').last().getByRole('button', { name: 'Stäng' })).toBeFocused();
});

for (const language of ['en', 'sv'] as const) {
  test(`axe finds nothing on the menus, dialogs and a notice (${language})`, async ({ page }) => {
    await login(page, state(), '/browse/lib?sel=report');
    if (language === 'sv') await page.getByRole('radio', { name: 'Svenska' }).click();
    const check = async () => expect((await axe(page)).violations).toEqual([]);
    const t = (en: string, sv: string) => (language === 'en' ? en : sv);

    await main(page).getByRole('button', { name: t('Create', 'Skapa') }).click();
    await expect(page.getByRole('menu')).toBeVisible();
    await check();
    await page.getByRole('menuitem', { name: t('New folder', 'Ny mapp') }).click();
    await dialog(page).getByRole('button', { name: t('Create', 'Skapa') }).click();
    await expect(dialog(page).locator('.field-error')).toBeVisible();
    await check();
    await page.keyboard.press('Escape');

    await page.getByRole('button', { name: t('More actions for report.pdf', 'Fler åtgärder för report.pdf') }).click();
    await expect(page.getByRole('menu')).toBeVisible();
    await check();
    await page.getByRole('menuitem', { name: t('Rename', 'Byt namn') }).click();
    await expect(dialog(page)).toBeVisible();
    await check();
    await page.keyboard.press('Escape');

    await details(page).getByRole('button', { name: t('Delete', 'Ta bort') }).click();
    await expect(page.getByRole('alertdialog')).toBeVisible();
    await check();
    await page.getByRole('alertdialog').getByRole('button', { name: t('Delete', 'Ta bort') }).click();
    await expect(page.getByRole('region', { name: t('Notifications', 'Aviseringar') }).getByRole('status')).not.toBeEmpty();
    await check();
  });
}
