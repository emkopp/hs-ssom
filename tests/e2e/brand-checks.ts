// Checks of how a page looks and loads. Their results are rule names, counts, and sizes
// only: the repository's logs are public, so page content and addresses are never reported.
import AxeBuilder from '@axe-core/playwright';
import type { Page } from '@playwright/test';

/** The narrowest screen the site supports (FR-017). */
export const NARROW_SCREEN = { width: 320, height: 640 };

/** The names of the accessibility rules broken seriously or critically, found by "axe". */
export async function seriousAccessibilityFaults(page: Page) {
  const { violations } = await new AxeBuilder({ page }).analyze();
  return violations
    .filter(({ impact }) => impact === 'serious' || impact === 'critical')
    .map(({ id }) => id);
}

// Code given as text runs in the browser. Written this way, the type check of these Node
// files does not need the browser's types.
export const scrollsSideways = (page: Page) =>
  page.evaluate<boolean>(
    'document.documentElement.scrollWidth > document.documentElement.clientWidth',
  );
