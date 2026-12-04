import { expect, type Locator, type Page } from '@playwright/test';
import { axe } from './helpers';

// Checks of the mobile layout (below 768px), shared by the mobile specs.

/** No scrolling sideways: neither the page nor a scroll container in it (main, a sheet, the list). */
export async function expectNoOverflow(page: Page) {
  const wide = await page.evaluate(() =>
    [document.documentElement, ...document.querySelectorAll<HTMLElement>('#main, .sheet-body, .table-wrap, .modal')]
      .filter((el) => el.scrollWidth > el.clientWidth)
      .map((el) => `${el.id || el.className}: ${el.scrollWidth} > ${el.clientWidth}`),
  );
  expect(wide).toEqual([]);
}

/** Every visible control (links in running text excepted) at least 44 x 44 CSS px; a checkbox or radio by its label. */
export async function expectTouchTargets(page: Page) {
  // Once a sheet or menu has slid in: a moving box measures a fraction under its size.
  await expect(page.locator('[data-entering]')).toHaveCount(0);
  const small = await page.evaluate(() => {
    const controls = document.querySelectorAll<HTMLElement>(
      'a[href], button, input, select, textarea, [role=button], [role=tab], [role=link], [role=menuitem], [role=radio], [role=checkbox], [role=treeitem][tabindex], [tabindex="0"]',
    );
    const found: string[] = [];
    for (const el of controls) {
      // Behind an open modal, or running text.
      if (el.closest('[inert], [aria-hidden=true], .markdown')) continue;
      const target = el instanceof HTMLInputElement && ['checkbox', 'radio'].includes(el.type) ? el.closest('label') ?? el : el;
      const r = target.getBoundingClientRect();
      // Not shown, or visually hidden (react-aria's hidden inputs and dismiss buttons: clipped, or inside a clipped box).
      const clipped = (node: Element | null): boolean =>
        !!node && node !== document.body && (getComputedStyle(node).clipPath === 'inset(50%)' || clipped(node.parentElement));
      if (r.width <= 1 || r.height <= 1 || getComputedStyle(target).visibility === 'hidden' || clipped(target)) continue;
      if (r.width < 44 || r.height < 44) {
        found.push(`${target.tagName.toLowerCase()}.${target.className} "${(el.getAttribute('aria-label') ?? el.textContent ?? '').trim().slice(0, 30)}" ${Math.round(r.width)}x${Math.round(r.height)}`);
      }
    }
    return found;
  });
  expect(small).toEqual([]);
}

/** The layout checks of one view: no overflow, touch targets, axe. */
export async function checkView(page: Page) {
  // Not halfway through the sheet's animation.
  await expect(page.locator('[data-entering], [data-exiting]')).toHaveCount(0);
  await expectNoOverflow(page);
  await expectTouchTargets(page);
  expect((await axe(page)).violations).toEqual([]);
}

/**
 * Focuses `control` as the keyboard would and returns the contrast of its focus ring against what is drawn
 * behind the ring (the parent's background for an outward ring, the control's own for an inward one).
 */
export async function focusRingContrast(page: Page, control: Locator) {
  await page.keyboard.press('Shift'); // keyboard modality: the focus below is focus-visible
  await control.focus();
  return control.evaluate((el) => {
    const s = getComputedStyle(el);
    if (!el.matches(':focus-visible, [data-focus-visible]') || s.outlineStyle === 'none' || parseFloat(s.outlineWidth) < 2) return 0;
    const rgba = (c: string) => (c.match(/[\d.]+/g) ?? []).map(Number).concat(1).slice(0, 4);
    // Backgrounds from the ring outwards until an opaque one, composited.
    const layers: number[][] = [];
    for (let e: Element | null = parseFloat(s.outlineOffset) < 0 ? el : el.parentElement; e; e = e.parentElement) {
      const c = rgba(getComputedStyle(e).backgroundColor);
      if (c[3] > 0) layers.push(c);
      if (c[3] >= 1) break;
    }
    let back = [255, 255, 255];
    for (const [r, g, b, a] of layers.reverse()) back = [r, g, b].map((v, i) => v * a + back[i] * (1 - a));
    const lum = ([r, g, b]: number[]) => {
      const [R, G, B] = [r, g, b].map((v) => (v /= 255) <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
      return 0.2126 * R + 0.7152 * G + 0.0722 * B;
    };
    const [l1, l2] = [lum(rgba(s.outlineColor)), lum(back)].sort((a, b) => b - a);
    return (l1 + 0.05) / (l2 + 0.05);
  });
}
