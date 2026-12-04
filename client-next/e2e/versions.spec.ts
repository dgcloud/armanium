import { readFileSync } from 'node:fs';
import { expect, test, type Locator, type Page } from '@playwright/test';
import { pdf } from './fixtures/make-fixtures.mjs';
import { axe, file, historyOf, login, mockBackend, signIn, type MockState } from './helpers';

const main = (page: Page) => page.getByRole('main');
const table = (page: Page) => page.locator('table.doc-table');
const row = (page: Page, name: string) => table(page).getByRole('row', { name: new RegExp(name.replace('.', '\\.')) });
const details = (page: Page) => page.getByRole('complementary');
const notices = (page: Page) => page.getByRole('region', { name: /^(Notifications|Aviseringar)$/ });
const dialog = (page: Page) => page.getByRole('dialog');
const menuItems = (page: Page) => page.getByRole('menu').getByRole('menuitem');
const versionsTab = (page: Page) => details(page).getByRole('tab', { name: /^(Versions|Versioner)$/ });
const history = (page: Page) => details(page).getByRole('list', { name: /^(Version history|Versionshistorik)$/ });
const versions = (page: Page) => history(page).getByRole('listitem');
const labels = (page: Page) => versions(page).locator('.version-label');
const preview = (page: Page) => page.getByRole('region', { name: /^(Preview|Förhandsgranskning)$/ });
const fileField = (page: Page) => dialog(page).getByLabel(/^(File|Fil)$/);
/** The visible labels of the version type radios. */
const radioLabels = (page: Page) => dialog(page).locator('.radio');

const state = (extra: Partial<MockState> = {}): MockState => ({ expired: false, ...extra });
const node = (s: MockState, id: string) => s.nodes!.find((n) => n.id === id)!;
const uploads = (s: MockState) => s.writes!.filter((w) => w.path.includes('/children')).map((w) => JSON.parse(w.body!) as Record<string, string>);
const txt = (name: string, text = 'new content') => ({ name, mimeType: 'text/plain', buffer: Buffer.from(text) });
/** 13 versions, 5.0 down to 1.0: more than one page of ten. */
const LONG = file('long', 'long.txt', 'lib', { mime: 'text/plain', size: 300, version: '5.0', modifiedAt: '2024-06-01T10:00:00.000+0000' });

async function openVersions(page: Page) {
  await versionsTab(page).click();
  await expect(versionsTab(page)).toHaveAttribute('aria-selected', 'true');
}

/** Presses Tab until `target` has focus (keyboard-only paths). */
async function tabTo(page: Page, target: Locator, max = 40) {
  for (let i = 0; i < max; i++) {
    if (await target.evaluate((el) => el === document.activeElement)) return;
    await page.keyboard.press('Tab');
  }
  await expect(target).toBeFocused();
}

test.describe('version history', () => {
  test('newest first with label, kind, date, modifier, size and comment; the current one marked; ten at a time', async ({ page }) => {
    const s = state({ extraNodes: [LONG] });
    await login(page, s, '/browse/lib?sel=long');
    await expect(details(page).getByRole('tab')).toHaveText(['Properties', 'Permissions', 'Versions', 'Comments (0)']);
    await expect(details(page).getByRole('tabpanel')).toContainText('Mimetype');
    await openVersions(page);
    await expect(labels(page)).toHaveText(['5.0', '4.2', '4.1', '4.0', '3.2', '3.1', '3.0', '2.2', '2.1', '2.0']);
    const first = versions(page).first();
    await expect(first).toContainText('Major');
    await expect(first).toContainText('Current');
    await expect(first).toContainText('Release 5.0');
    await expect(first).toContainText('Jun 1, 2024');
    await expect(first).toContainText('Administrator');
    await expect(first).toContainText('300 B');
    await expect(versions(page).nth(1)).toContainText('Minor');
    await expect(versions(page).filter({ hasText: 'Current' })).toHaveCount(1);
    await expect(details(page).getByRole('status').filter({ hasText: 'Showing 10 of 13' })).toBeVisible();
    await details(page).getByRole('button', { name: 'Show more' }).click();
    await expect(labels(page)).toHaveCount(13);
    await expect(labels(page).last()).toHaveText('1.0');
    // No more pages: the button is gone and focus stays in the block.
    await expect(details(page).getByRole('button', { name: 'Show more' })).toHaveCount(0);
    await expect(details(page).getByRole('status').filter({ hasText: 'Showing 13 of 13' })).toBeFocused();
  });

  test('a document that was never versioned says so', async ({ page }) => {
    await login(page, state(), '/browse/alpha?sel=notes');
    await openVersions(page);
    await expect(details(page).getByRole('tabpanel')).toContainText('This document has no version history yet.');
    await expect(history(page)).toHaveCount(0);
  });

  test('on the document page too; a version is downloaded by a real link', async ({ page }) => {
    await login(page, state(), '/document/report');
    await openVersions(page);
    await expect(labels(page)).toHaveText(['1.2', '1.1', '1.0']);
    const link = history(page).getByRole('link', { name: 'Download version 1.0' });
    await expect(link).toHaveAttribute('href', /\/nodes\/report\/versions\/1\.0\/content\?attachment=true/);
    const download = page.waitForEvent('download');
    await link.click();
    const done = await download;
    expect(done.suggestedFilename()).toBe('report.pdf');
    expect(readFileSync((await done.path())!, 'utf8')).toBe('Content of report.pdf 1.0');
  });

  test('a reader sees the history and downloads, nothing that changes', async ({ page }) => {
    const s = state();
    await mockBackend(page, s);
    await page.goto('/browse/lib?sel=report');
    await signIn(page, 'rita');
    await expect(details(page).getByRole('list', { name: 'Document actions' }).getByRole('link')).toHaveText(['View', 'Download']);
    await openVersions(page);
    await expect(labels(page)).toHaveText(['1.2', '1.1', '1.0']);
    await expect(history(page).getByRole('link')).toHaveText(['Download', 'Download', 'Download']);
    await expect(details(page).getByRole('tabpanel').getByRole('button')).toHaveCount(0);
    await page.getByRole('button', { name: 'More actions for report.pdf' }).click();
    await expect(menuItems(page)).toHaveText(['View', 'Download']);
    expect(s.writes).toEqual([]);
  });
});

test.describe('upload new version', () => {
  test('minor by default from the quick actions, with a comment: history, details, list row and size follow', async ({ page }) => {
    const s = state();
    await login(page, s, '/browse/lib?sel=report');
    await details(page).getByRole('list', { name: 'Document actions' }).getByRole('button', { name: 'Upload new version' }).click();
    await expect(dialog(page).getByRole('heading')).toHaveText('Upload new version of “report.pdf”');
    await expect(fileField(page)).toBeFocused();
    await expect(dialog(page).getByRole('radiogroup', { name: 'Version type' })).toBeVisible();
    await expect(radioLabels(page)).toHaveText(['Minor version (1.3)', 'Major version (2.0)']);
    await expect(dialog(page).getByRole('radio', { name: 'Minor version (1.3)' })).toBeChecked();
    // No file: said under the field, which gets focus.
    await dialog(page).getByRole('button', { name: 'Upload' }).click();
    await expect(dialog(page).locator('.field-error')).toHaveText('Choose a file.');
    await expect(fileField(page)).toBeFocused();
    await expect(fileField(page)).toHaveAttribute('aria-invalid', 'true');
    await fileField(page).setInputFiles({ name: 'report-v2.pdf', mimeType: 'application/pdf', buffer: pdf(5) });
    await expect(dialog(page).locator('.field-warning')).toHaveCount(0);
    await dialog(page).getByRole('textbox', { name: 'Comment' }).fill('Figures for Q4');
    await dialog(page).getByRole('button', { name: 'Upload' }).click();
    await expect(dialog(page)).toHaveCount(0);
    await expect(notices(page).getByRole('status')).toHaveText('Version 1.3 of “report.pdf” was uploaded.');
    expect(uploads(s)).toEqual([{ filedata: 'report-v2.pdf', name: 'report.pdf', overwrite: 'true', majorVersion: 'false', comment: 'Figures for Q4' }]);
    // Focus is back on the control that opened the dialog.
    await expect(details(page).getByRole('button', { name: 'Upload new version' })).toBeFocused();
    await expect(details(page).locator('.details-title .muted')).toHaveText(/v1\.3$/);
    await expect(row(page, 'report.pdf').getByRole('gridcell').nth(3)).toHaveText('1.3');
    await expect(row(page, 'report.pdf')).not.toContainText('2 MB');
    await openVersions(page);
    await expect(labels(page)).toHaveText(['1.3', '1.2', '1.1', '1.0']);
    await expect(versions(page).first()).toContainText('Current');
    await expect(versions(page).first()).toContainText('Figures for Q4');
  });

  test('major from the row menu and from the Versions tab; a file of another type is warned about', async ({ page }) => {
    const s = state();
    await login(page, s, '/browse/lib?sel=budget');
    await page.getByRole('button', { name: 'More actions for budget.xlsx' }).click();
    await page.getByRole('menuitem', { name: 'Upload new version' }).click();
    await fileField(page).setInputFiles(txt('budget-2025.xlsx'));
    await radioLabels(page).filter({ hasText: 'Major version (2.0)' }).click();
    await expect(dialog(page).getByRole('radio', { name: 'Major version (2.0)' })).toBeChecked();
    await dialog(page).getByRole('button', { name: 'Upload' }).click();
    await expect(notices(page).getByRole('status')).toHaveText('Version 2.0 of “budget.xlsx” was uploaded.');
    await expect(page.getByRole('button', { name: 'More actions for budget.xlsx' })).toBeFocused();

    await openVersions(page);
    await expect(labels(page)).toHaveText(['2.0', '1.0']);
    await details(page).getByRole('tabpanel').getByRole('button', { name: 'Upload new version' }).click();
    await expect(radioLabels(page)).toHaveText(['Minor version (2.1)', 'Major version (3.0)']);
    await fileField(page).setInputFiles(txt('budget.csv'));
    const warning = dialog(page).locator('.field-warning');
    await expect(warning).toHaveText('“budget.csv” is of another type than “budget.xlsx”. The document keeps its name and type, so the new version may not open or preview correctly.');
    await expect(dialog(page).getByRole('status')).toContainText('another type');
    await expect(fileField(page)).toHaveAttribute('aria-describedby', /warning/);
    await fileField(page).setInputFiles(txt('Budget-new.XLSX'));
    await expect(warning).toHaveCount(0);
    await fileField(page).setInputFiles(txt('budget.csv'));
    await dialog(page).getByRole('button', { name: 'Upload' }).click();
    await expect(notices(page).locator('.notice').last()).toHaveText('Version 2.1 of “budget.xlsx” was uploaded.');
    await expect(labels(page)).toHaveText(['2.1', '2.0', '1.0']);
    expect(uploads(s).map((u) => [u.filedata, u.name, u.majorVersion])).toEqual([
      ['budget-2025.xlsx', 'budget.xlsx', 'true'],
      ['budget.csv', 'budget.xlsx', 'false'],
    ]);
  });

  test('progress while it uploads; Escape does not close, Cancel stops it and nothing is stored', async ({ page }) => {
    let release!: () => void;
    const s = state({ uploadHold: new Promise<void>((r) => (release = r)) });
    await login(page, s, '/browse/lib?sel=report');
    await details(page).getByRole('button', { name: 'Upload new version' }).click();
    await fileField(page).setInputFiles({ name: 'big.pdf', mimeType: 'application/pdf', buffer: pdf(3, 200) });
    await dialog(page).getByRole('button', { name: 'Upload' }).click();
    const bar = dialog(page).getByRole('progressbar', { name: 'Uploading big.pdf' });
    await expect(bar).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(dialog(page)).toBeVisible();
    await dialog(page).getByRole('button', { name: 'Cancel' }).click();
    await expect(dialog(page)).toHaveCount(0);
    release();
    await openVersions(page);
    await expect(labels(page)).toHaveText(['1.2', '1.1', '1.0']);
    expect(node(s, 'report').version).toBe('1.2');
    await expect(notices(page).getByRole('alert')).toHaveCount(0);
  });

  test('a never-versioned document keeps its content as 1.0 and gets 1.1; also from the upload conflict dialog', async ({ page }) => {
    const s = state({ extraNodes: [file('plain', 'plain.txt', 'alpha', { mime: 'text/plain', size: 5 })] });
    await login(page, s, '/browse/alpha?sel=notes');
    await details(page).getByRole('button', { name: 'Upload new version' }).click();
    await expect(radioLabels(page)).toHaveText(['Minor version (1.1)', 'Major version (2.0)']);
    await fileField(page).setInputFiles(txt('notes.txt'));
    await dialog(page).getByRole('button', { name: 'Upload' }).click();
    await expect(notices(page).getByRole('status')).toHaveText('Version 1.1 of “notes.txt” was uploaded.');
    expect(s.writes!.map((w) => `${w.method} ${w.path.replace(/\?.*/, '')}`)).toEqual(['PUT /alfresco/api/-default-/public/alfresco/versions/1/nodes/notes', 'POST /alfresco/api/-default-/public/alfresco/versions/1/nodes/alpha/children']);
    await openVersions(page);
    await expect(labels(page)).toHaveText(['1.1', '1.0']);

    // The same through the upload queue's conflict dialog.
    const chooser = page.waitForEvent('filechooser');
    await main(page).getByRole('button', { name: 'Upload' }).click();
    await (await chooser).setFiles([txt('plain.txt')]);
    await page.getByRole('region', { name: 'Uploads' }).getByRole('button', { name: 'Choose what to do' }).click();
    await dialog(page).getByRole('button', { name: 'Upload as new version' }).click();
    await expect(page.getByRole('region', { name: 'Uploads' })).toContainText('Uploaded as version 1.1');
    expect(historyOf(s, node(s, 'plain')).map((v) => v.label)).toEqual(['1.1', '1.0']);
  });

  test('refusals: 403, 409 locked and 404 are reported, and the view is updated', async ({ page }) => {
    const s = state();
    await login(page, s, '/browse/lib?sel=report');
    const tryUpload = async () => {
      await details(page).getByRole('list', { name: 'Document actions' }).getByRole('button', { name: 'Upload new version' }).click();
      await fileField(page).setInputFiles(txt('report.pdf'));
      await dialog(page).getByRole('button', { name: 'Upload' }).click();
      await expect(dialog(page)).toHaveCount(0);
    };
    s.ops = { report: [] };
    await tryUpload();
    await expect(notices(page).getByRole('alert')).toHaveText('You are not allowed to change “report.pdf” (any more). The view has been updated.');
    await expect(details(page).getByRole('button', { name: 'Upload new version' })).toHaveCount(0);

    s.ops = {};
    await page.reload();
    await expect(details(page).getByRole('button', { name: 'Upload new version' })).toBeVisible();
    node(s, 'report').locked = true;
    await tryUpload();
    await expect(notices(page).getByRole('alert').last()).toHaveText('“report.pdf” is locked. The view has been updated.');
    await expect(details(page).getByText('Locked by Carl Creator')).toBeVisible();
    await expect(details(page).getByRole('button', { name: 'Upload new version' })).toHaveCount(0);

    node(s, 'report').locked = false;
    await page.reload();
    await details(page).getByRole('list', { name: 'Document actions' }).getByRole('button', { name: 'Upload new version' }).click();
    s.nodes!.splice(s.nodes!.indexOf(node(s, 'report')), 1);
    await fileField(page).setInputFiles(txt('report.pdf'));
    await dialog(page).getByRole('button', { name: 'Upload' }).click();
    await expect(notices(page).getByRole('alert').last()).toHaveText('“report.pdf” no longer exists. The view has been updated.');
    await expect(row(page, 'report.pdf')).toHaveCount(0);
  });
});

test.describe('revert', () => {
  test('confirms with major/minor and comment; the old content becomes a new version on top', async ({ page }) => {
    const s = state();
    await login(page, s, '/browse/lib?sel=report');
    await openVersions(page);
    // The current version cannot be reverted to.
    await expect(history(page).getByRole('button')).toHaveText(['Revert', 'Revert']);
    await history(page).getByRole('button', { name: 'Revert to version 1.0' }).click();
    await expect(dialog(page).getByRole('heading')).toHaveText('Revert “report.pdf” to version 1.0?');
    await expect(dialog(page)).toContainText('Version 1.0 is restored as a new version on top: its content together with its properties, the name and title included. No version is removed.');
    await expect(dialog(page).getByRole('radio', { name: 'Minor version (1.3)' })).toBeChecked();
    await radioLabels(page).filter({ hasText: 'Major version (2.0)' }).click();
    await expect(dialog(page).getByRole('radio', { name: 'Major version (2.0)' })).toBeChecked();
    await dialog(page).getByRole('textbox', { name: 'Comment' }).fill('Back to the first draft');
    await dialog(page).getByRole('button', { name: 'Revert' }).click();
    await expect(dialog(page)).toHaveCount(0);
    await expect(notices(page).getByRole('status')).toHaveText('“report.pdf” was reverted to version 1.0; it is now version 2.0.');
    await expect(labels(page)).toHaveText(['2.0', '1.2', '1.1', '1.0']);
    await expect(versions(page).first()).toContainText('Back to the first draft');
    await expect(versions(page).first()).toContainText('Current');
    await expect(history(page).getByRole('button', { name: 'Revert to version 1.0' })).toBeFocused();
    await expect(row(page, 'report.pdf').getByRole('gridcell').nth(3)).toHaveText('2.0');
    expect(s.writes!.at(-1)).toMatchObject({ method: 'POST', body: JSON.stringify({ majorVersion: true, comment: 'Back to the first draft' }) });
  });

  test('refusals: 403, 409 locked and 404 (version gone) are reported, and the view is updated', async ({ page }) => {
    const s = state();
    await login(page, s, '/browse/lib?sel=report');
    await openVersions(page);
    const tryRevert = async (label: string) => {
      await history(page).getByRole('button', { name: `Revert to version ${label}` }).click();
      await dialog(page).getByRole('button', { name: 'Revert' }).click();
      await expect(dialog(page)).toHaveCount(0);
    };
    s.ops = { report: [] };
    await tryRevert('1.1');
    await expect(notices(page).getByRole('alert')).toHaveText('You are not allowed to change “report.pdf” (any more). The view has been updated.');
    await expect(history(page).getByRole('button')).toHaveCount(0);

    s.ops = {};
    await page.reload();
    await openVersions(page);
    await expect(history(page).getByRole('button')).toHaveCount(2);
    node(s, 'report').locked = true;
    await tryRevert('1.1');
    await expect(notices(page).getByRole('alert').last()).toHaveText('“report.pdf” is locked. The view has been updated.');
    await expect(history(page).getByRole('button')).toHaveCount(0);

    node(s, 'report').locked = false;
    await page.reload();
    await openVersions(page);
    await expect(history(page).getByRole('button')).toHaveCount(2);
    const all = historyOf(s, node(s, 'report'));
    all.splice(all.findIndex((v) => v.label === '1.0'), 1);
    await tryRevert('1.0');
    await expect(notices(page).getByRole('alert').last()).toHaveText('“report.pdf” no longer exists. The view has been updated.');
    await expect(labels(page)).toHaveText(['1.2', '1.1']);
    expect(node(s, 'report').version).toBe('1.2');
  });
});

test('the open document shows the new content after a new version and after a revert; thumbnails reload', async ({ page }) => {
  const s = state();
  await login(page, s, '/document/report');
  await expect(preview(page).getByText('of 3')).toBeVisible();
  await details(page).getByRole('button', { name: 'Upload new version' }).click();
  await fileField(page).setInputFiles({ name: 'report.pdf', mimeType: 'application/pdf', buffer: pdf(5) });
  await dialog(page).getByRole('button', { name: 'Upload' }).click();
  await expect(preview(page).getByText('of 5')).toBeVisible();
  await expect(details(page).locator('.details-title .muted')).toHaveText(/v1\.3$/);
  await openVersions(page);
  await history(page).getByRole('button', { name: 'Revert to version 1.2' }).click();
  await dialog(page).getByRole('button', { name: 'Revert' }).click();
  await expect(preview(page).getByText('of 3')).toBeVisible();
  await expect(labels(page)).toHaveText(['1.4', '1.3', '1.2', '1.1', '1.0']);

  // Grid view: the thumbnail URL follows the content.
  await page.goto('/browse/lib?sel=photo');
  await page.getByRole('button', { name: 'Grid view' }).click();
  const thumb = main(page).locator('.doc-card').filter({ hasText: 'photo.png' }).locator('img');
  const before = await thumb.getAttribute('src');
  await details(page).getByRole('button', { name: 'Upload new version' }).click();
  await fileField(page).setInputFiles({ name: 'photo.png', mimeType: 'image/png', buffer: Buffer.from('png') });
  await dialog(page).getByRole('button', { name: 'Upload' }).click();
  await expect(notices(page).getByRole('status').last()).toContainText('Version 1.1 of “photo.png”');
  await expect(thumb).not.toHaveAttribute('src', before!);
});

test('after a new version the preview waits for the re-created rendition instead of failing', async ({ page }) => {
  const s = state();
  await login(page, s, '/document/minutes');
  node(s, 'minutes').locked = false;
  await page.reload();
  await expect(preview(page).getByText('of 3')).toBeVisible();
  // The repository is re-creating the pdf rendition: its content is missing for a moment.
  s.renditionFailures = 2;
  await details(page).getByRole('button', { name: 'Upload new version' }).click();
  await fileField(page).setInputFiles(txt('minutes.docx', 'new text'));
  await dialog(page).getByRole('button', { name: 'Upload' }).click();
  await expect(notices(page).getByRole('status').last()).toContainText('Version 2.1 of “minutes.docx”');
  await expect.poll(() => s.renditionFailures).toBe(0);
  await expect(preview(page).getByText('of 3')).toBeVisible();
  await expect(preview(page)).not.toContainText('could not be loaded');
});

test('the Revert confirmation says the properties, name and title too, come back with the content', async ({ page }) => {
  await login(page, state(), '/browse/lib?sel=report');
  await openVersions(page);
  await history(page).getByRole('button', { name: 'Revert to version 1.0' }).click();
  await expect(dialog(page)).toContainText('Version 1.0 is restored as a new version on top: its content together with its properties, the name and title included.');
  await dialog(page).getByRole('button', { name: 'Cancel' }).click();
  await page.getByRole('radio', { name: 'Svenska' }).click();
  await openVersions(page);
  await history(page).getByRole('button', { name: 'Återställ till version 1.0' }).click();
  await expect(dialog(page)).toContainText('Version 1.0 återställs som en ny version överst: innehållet tillsammans med egenskaperna, även namn och titel.');
});

test.describe('locked by another user', () => {
  test('says by whom in list, grid, panel and document page, and offers nothing that changes anywhere', async ({ page }) => {
    const s = state();
    await login(page, s, '/browse/lib?sel=minutes');
    const badge = row(page, 'minutes.docx').locator('.lock-badge');
    await expect(badge).toHaveText('LockedLocked by Carl Creator');
    await expect(badge.locator('.visually-hidden')).toHaveText('Locked by Carl Creator');
    await expect(details(page).locator('.lock-badge')).toHaveText('Locked by Carl Creator');
    // Copying leaves the locked document as it is; the site manager may unlock it (M3b), nothing else.
    await expect(details(page).getByRole('list', { name: 'Document actions' }).getByRole('button')).toHaveText(['Unlock', 'Copy to…']);
    await openVersions(page);
    await expect(labels(page)).toHaveText(['2.0', '1.2', '1.1', '1.0']);
    await expect(details(page).getByRole('tabpanel').getByRole('button')).toHaveCount(0);
    await page.getByRole('button', { name: 'More actions for minutes.docx' }).click();
    await expect(menuItems(page)).toHaveText(['View', 'Download', 'Unlock', 'Copy to…']);
    await page.keyboard.press('Escape');

    await page.getByRole('button', { name: 'Grid view' }).click();
    await expect(main(page).locator('.doc-card').filter({ hasText: 'minutes.docx' }).locator('.visually-hidden')).toHaveText('Locked by Carl Creator');

    await page.getByRole('button', { name: 'List view' }).click();
    await page.goto('/document/minutes');
    await expect(main(page).locator('.lock-badge')).toHaveText('Locked by Carl Creator');
    await expect(details(page).getByRole('button')).not.toHaveText([/Upload new version|Edit properties|Delete/]);
    await openVersions(page);
    await expect(details(page).getByRole('tabpanel').getByRole('button')).toHaveCount(0);

    // The upload conflict dialog offers no new version of it either.
    await page.goto('/browse/lib');
    const chooser = page.waitForEvent('filechooser');
    await main(page).getByRole('button', { name: 'Upload' }).click();
    await (await chooser).setFiles([txt('minutes.docx')]);
    await page.getByRole('region', { name: 'Uploads' }).getByRole('button', { name: 'Choose what to do' }).click();
    await expect(dialog(page).getByRole('button')).toHaveText(['Skip', 'Keep both']);
    expect(s.writes!.filter((w) => !w.path.includes('/children'))).toEqual([]);
  });

  test('locked by the signed-in user: "you", and the actions stay', async ({ page }) => {
    const s = state();
    await mockBackend(page, s);
    s.nodes!.find((n) => n.id === 'minutes')!.lockOwner = 'admin';
    await page.goto('/browse/lib?sel=minutes');
    await signIn(page, 'admin');
    await expect(row(page, 'minutes.docx').locator('.visually-hidden')).toHaveText('Locked by you');
    await expect(details(page).locator('.lock-badge')).toHaveText('Locked by you');
    await expect(details(page).getByRole('list', { name: 'Document actions' }).getByRole('button')).toHaveText(['Upload new version', 'Unlock', 'Copy to…', 'Move to…', 'Delete']);
    await openVersions(page);
    await expect(history(page).getByRole('button')).toHaveText(['Revert', 'Revert', 'Revert']);
  });
});

test('Swedish: Versioner, Ladda upp ny version, Återställ, låst av', async ({ page }) => {
  const s = state();
  await login(page, s, '/browse/lib?sel=report');
  await page.getByRole('radio', { name: 'Svenska' }).click();
  await expect(details(page).getByRole('tab')).toHaveText(['Egenskaper', 'Behörigheter', 'Versioner', 'Kommentarer (2)']);
  await openVersions(page);
  await expect(versions(page).first()).toContainText('Delversion');
  await expect(versions(page).first()).toContainText('Aktuell');
  await expect(history(page).getByRole('link', { name: 'Ladda ner version 1.1' })).toHaveText('Ladda ner');
  await details(page).getByRole('tabpanel').getByRole('button', { name: 'Ladda upp ny version' }).click();
  await expect(dialog(page).getByRole('heading')).toHaveText('Ladda upp ny version av ”report.pdf”');
  await expect(dialog(page).getByRole('radiogroup', { name: 'Versionstyp' })).toBeVisible();
  await expect(radioLabels(page)).toHaveText(['Delversion (1.3)', 'Huvudversion (2.0)']);
  await fileField(page).setInputFiles(txt('rapport.txt'));
  await expect(dialog(page).locator('.field-warning')).toContainText('är av en annan typ än ”report.pdf”');
  await dialog(page).getByRole('textbox', { name: 'Kommentar' }).fill('Ny text');
  await dialog(page).getByRole('button', { name: 'Ladda upp' }).click();
  await expect(notices(page).getByRole('status')).toHaveText('Version 1.3 av ”report.pdf” har laddats upp.');
  await history(page).getByRole('button', { name: 'Återställ till version 1.1' }).click();
  await expect(dialog(page).getByRole('heading')).toHaveText('Återställa ”report.pdf” till version 1.1?');
  await dialog(page).getByRole('button', { name: 'Återställ' }).click();
  await expect(notices(page).getByRole('status').locator('.notice').last()).toHaveText('”report.pdf” har återställts till version 1.1 och är nu version 1.4.');
  await page.goto('/browse/lib?sel=minutes');
  // A lock only is "Låst av"; "Utcheckad av" is for a checked-out original (M3b).
  await expect(details(page).locator('.lock-badge')).toHaveText('Låst av Carl Creator');
  await expect(row(page, 'minutes.docx').locator('.visually-hidden')).toHaveText('Låst av Carl Creator');
});

test('keyboard only: open the Versions tab, upload a major version, revert, download link reachable', async ({ page }) => {
  const s = state();
  await login(page, s, '/document/report');
  const tab = versionsTab(page);
  await tabTo(page, details(page).getByRole('tab', { name: 'Properties' }));
  // Past Permissions.
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('ArrowRight');
  await expect(tab).toBeFocused();
  await expect(tab).toHaveAttribute('aria-selected', 'true');
  const upload = details(page).getByRole('tabpanel').getByRole('button', { name: 'Upload new version' });
  // Playwright turns file chooser interception on without waiting for it: subscribe well before the key press.
  const chooser = page.waitForEvent('filechooser');
  await tabTo(page, upload);
  await page.keyboard.press('Enter');
  await expect(fileField(page)).toBeFocused();
  await page.keyboard.press('Space');
  await (await chooser).setFiles([{ name: 'report.pdf', mimeType: 'application/pdf', buffer: pdf(3) }]);
  await page.keyboard.press('Tab');
  await expect(dialog(page).getByRole('radio', { name: 'Minor version (1.3)' })).toBeFocused();
  await page.keyboard.press('ArrowDown');
  await expect(dialog(page).getByRole('radio', { name: 'Major version (2.0)' })).toBeChecked();
  await page.keyboard.press('Tab');
  await page.keyboard.type('Keyboard');
  await tabTo(page, dialog(page).getByRole('button', { name: 'Upload' }));
  await page.keyboard.press('Enter');
  await expect(notices(page).getByRole('status')).toHaveText('Version 2.0 of “report.pdf” was uploaded.');
  await expect(upload).toBeFocused();

  const revert = history(page).getByRole('button', { name: 'Revert to version 1.2' });
  await tabTo(page, history(page).getByRole('link', { name: 'Download version 1.2' }));
  await page.keyboard.press('Tab');
  await expect(revert).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(dialog(page)).toBeVisible();
  await tabTo(page, dialog(page).getByRole('button', { name: 'Revert' }));
  await page.keyboard.press('Enter');
  await expect(notices(page).getByRole('status').locator('.notice').last()).toHaveText('“report.pdf” was reverted to version 1.2; it is now version 2.1.');
  await expect(revert).toBeFocused();
  // Escape closes the dialog and focus goes back to the Revert button.
  await page.keyboard.press('Enter');
  await page.keyboard.press('Escape');
  await expect(dialog(page)).toHaveCount(0);
  await expect(revert).toBeFocused();
});

test('the Revert dialog gives focus back to its button while an earlier dialog still waits for the list', async ({ page }) => {
  await login(page, state(), '/browse/lib?sel=report');
  // The list's refetch after the new version is held, so the view has not settled after that dialog.
  let release!: () => void;
  const held = new Promise<void>((resolve) => (release = resolve));
  await page.route(
    (url) => url.pathname.endsWith('/nodes/lib/children'),
    async (route) => {
      if (route.request().method() === 'GET') await held;
      await route.fallback();
    },
  );
  await details(page).getByRole('button', { name: 'Upload new version' }).click();
  await fileField(page).setInputFiles({ name: 'report.pdf', mimeType: 'application/pdf', buffer: pdf(3) });
  await dialog(page).getByRole('button', { name: 'Upload' }).click();
  await expect(notices(page).getByRole('status')).toHaveText('Version 1.3 of “report.pdf” was uploaded.');
  await openVersions(page);
  await expect(labels(page).first()).toHaveText('1.3');
  const revert = history(page).getByRole('button', { name: 'Revert to version 1.1' });
  // Each close puts focus on the page body for a moment before it goes back: the earlier dialog must not take it.
  for (let i = 0; i < 15; i++) {
    await revert.click();
    await expect(dialog(page)).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(dialog(page)).toHaveCount(0);
    await expect(revert).toBeFocused();
  }
  release();
});

test('Revert pressed the moment the new version dialog closes: focus goes back to Revert, not to Upload new version', async ({ page }) => {
  await login(page, state(), '/browse/lib?sel=report');
  await openVersions(page);
  const panel = details(page).getByRole('tabpanel');
  const revert = history(page).getByRole('button', { name: 'Revert to version 1.1' });
  await panel.getByRole('button', { name: 'Upload new version' }).click();
  await fileField(page).setInputFiles({ name: 'report.pdf', mimeType: 'application/pdf', buffer: pdf(3) });
  // As the dialog goes, the user presses Revert: sooner than Playwright could, before the closed dialog placed focus.
  await page.evaluate(() => {
    const observer = new MutationObserver(() => {
      if (document.querySelector('.modal-overlay')) return;
      observer.disconnect();
      const button = document.querySelector<HTMLElement>('[aria-label="Revert to version 1.1"]')!;
      const { x, y, width, height } = button.getBoundingClientRect();
      const at = { bubbles: true, cancelable: true, composed: true, pointerId: 1, pointerType: 'mouse', isPrimary: true, button: 0, detail: 1, clientX: x + width / 2, clientY: y + height / 2 };
      button.dispatchEvent(new PointerEvent('pointerdown', { ...at, buttons: 1 }));
      button.focus(); // as the browser does on a real mouse down
      button.dispatchEvent(new PointerEvent('pointerup', at));
      button.dispatchEvent(new MouseEvent('click', at));
    });
    observer.observe(document.body, { childList: true, subtree: true });
  });
  await dialog(page).getByRole('button', { name: 'Upload' }).click();
  await expect(dialog(page).getByRole('heading')).toHaveText('Revert “report.pdf” to version 1.1?');
  await expect(labels(page).first()).toHaveText('1.3');
  // Escape just before a pending focus check of the closed dialog runs (if one is pending: its 50 ms timer).
  // The check then comes after the Revert dialog has gone but before react-aria gives focus back.
  await page.evaluate(async () => {
    const timeout = window.setTimeout;
    const pending = await new Promise<TimerHandler | null>((resolve) => {
      window.setTimeout = ((handler: TimerHandler, ms?: number, ...args: unknown[]) =>
        ms === 50 ? (resolve(handler), 0) : timeout(handler, ms, ...args)) as typeof window.setTimeout;
      timeout(() => resolve(null), 200);
    });
    window.setTimeout = timeout;
    document.activeElement!.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    if (typeof pending === 'function') pending();
  });
  await expect(dialog(page)).toHaveCount(0);
  await expect(revert).toBeFocused();
});

for (const language of ['en', 'sv'] as const) {
  test(`axe finds nothing on the Versions tab and both dialogs (${language})`, async ({ page }) => {
    await login(page, state({ extraNodes: [LONG] }), '/browse/lib?sel=long');
    if (language === 'sv') await page.getByRole('radio', { name: 'Svenska' }).click();
    const t = (en: string, sv: string) => (language === 'en' ? en : sv);
    const check = async () => expect((await axe(page)).violations).toEqual([]);
    await openVersions(page);
    await expect(labels(page)).toHaveCount(10);
    await check();
    await details(page).getByRole('tabpanel').getByRole('button', { name: t('Upload new version', 'Ladda upp ny version') }).click();
    await dialog(page).getByRole('button', { name: t('Upload', 'Ladda upp') }).click();
    await fileField(page).setInputFiles(txt('long.csv'));
    await expect(dialog(page).locator('.field-warning')).toBeVisible();
    await check();
    await page.keyboard.press('Escape');
    await history(page).getByRole('button', { name: t('Revert to version 4.2', 'Återställ till version 4.2') }).click();
    await expect(dialog(page)).toBeVisible();
    await check();
  });
}
