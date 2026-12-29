// What a phone reads when it installs the site (docs/specs/021-installable-app, FR-001 to
// FR-004 and FR-027): the committed manifest, icons, and tags of the page.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const web = new URL('../../apps/web/', import.meta.url);
const read = (path: string) => readFileSync(new URL(path, web));
const page = read('index.html').toString('utf8');
const manifest = JSON.parse(read('public/manifest.webmanifest').toString('utf8')) as {
  icons: { src: string; sizes: string; type: string; purpose: string }[];
};

/** The size and kind of a PNG, from its first chunk, and whether it names a clear color. */
function png(path: string) {
  const bytes = read(path);
  expect(bytes.subarray(0, 8).toString('hex')).toBe('89504e470d0a1a0a');
  return {
    width: bytes.readUInt32BE(16),
    height: bytes.readUInt32BE(20),
    // 2 is color without transparency. 6 would be with it.
    colorType: bytes.readUInt8(25),
    clearColor: bytes.includes('tRNS'),
  };
}

const solid = (size: number) => ({ width: size, height: size, colorType: 2, clearColor: false });

describe('the installable app', () => {
  it('has the approved names, colors, first page, and icons', () => {
    const icon = (file: string, size: number, purpose: string) => ({
      src: `/icons/${file}`,
      sizes: `${size}x${size}`,
      type: 'image/png',
      purpose,
    });
    expect(manifest).toEqual({
      id: '/',
      name: 'Holy Spirit Supernatural School of Ministry',
      short_name: 'HS-SSOM',
      lang: 'en',
      start_url: '/',
      scope: '/',
      display: 'standalone',
      theme_color: '#FFFFFF',
      background_color: '#FFFFFF',
      icons: [
        icon('app-192.png', 192, 'any'),
        icon('app-512.png', 512, 'any'),
        icon('app-maskable-512.png', 512, 'maskable'),
      ],
    });
  });

  it.each([
    ['app-180.png', 180],
    ['app-192.png', 192],
    ['app-512.png', 512],
    ['app-maskable-512.png', 512],
  ])('has %s, %i pixels square, with nothing transparent', (file, size) => {
    expect(png(`public/icons/${file}`)).toEqual(solid(size));
  });

  it('is linked from the page, with the icon and name for an iPhone', () => {
    expect(page).toContain('<link rel="manifest" href="/manifest.webmanifest" />');
    expect(page).toContain('<link rel="apple-touch-icon" href="/icons/app-180.png" />');
    expect(page).toContain('<meta name="apple-mobile-web-app-title" content="HS-SSOM" />');
  });

  // The design: a theme color tag would also color the browser's bar, and "viewport-fit=cover"
  // would let the page run under a notch or home bar.
  it('adds no theme color tag, and leaves the viewport as it was', () => {
    expect(page).not.toContain('theme-color');
    expect(page).not.toContain('viewport-fit');
  });
});
