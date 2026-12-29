// Draws the app icons from the two SVG files in docs/design/assets into PNG files that the
// site serves (docs/specs/021-installable-app, FR-002). Run: npm run icons
// The PNGs are committed: run this only when a drawing changes. No build or release does.
// It uses the browser that the tests use ("npx playwright install chromium").
import { chromium } from '@playwright/test';
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const ASSETS = new URL('../docs/design/assets/', import.meta.url);
const OUT = new URL('../apps/web/public/icons/', import.meta.url);

/** The addresses are remembered by phones, so they do not change. */
const ICONS = [
  { file: 'app-180.png', from: 'app-icon.svg', size: 180 },
  { file: 'app-192.png', from: 'app-icon.svg', size: 192 },
  { file: 'app-512.png', from: 'app-icon.svg', size: 512 },
  { file: 'app-maskable-512.png', from: 'app-icon-maskable.svg', size: 512 },
];

const browser = await chromium.launch();
try {
  const page = await browser.newPage();
  for (const { file, from, size } of ICONS) {
    const drawing = readFileSync(new URL(from, ASSETS), 'utf8');
    await page.setViewportSize({ width: size, height: size });
    await page.setContent(
      `<style>body{margin:0}svg{display:block;width:${size}px;height:${size}px}</style>${drawing}`,
    );
    writeFileSync(new URL(file, OUT), await page.screenshot());
    console.log(`wrote ${fileURLToPath(new URL(file, OUT))}`);
  }
} finally {
  await browser.close();
}
