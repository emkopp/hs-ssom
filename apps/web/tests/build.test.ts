// The site's Content Security Policy allows styles, fonts, and images only as files from the
// site's own address. These checks keep the source and the build within it (FR-007, FR-018).
import { describe, expect, it } from 'vitest';

const sources = import.meta.glob<string>(['../src/**/*.{css,ts,tsx,svg}', '../index.html'], {
  query: '?raw',
  import: 'default',
  eager: true,
});

/** The files whose text matches, so a failure names them. */
const matching = (pattern: RegExp, files = Object.keys(sources)) =>
  files.filter((file) => pattern.test(sources[file] ?? ''));

const only = (extension: RegExp) => Object.keys(sources).filter((file) => extension.test(file));

describe('the build', () => {
  it('never turns a small file into inline "data:" text', async () => {
    // A variable path, so the type check does not pull the build settings into the web app.
    const path = '../vite.config.ts';
    const { default: config } = (await import(/* @vite-ignore */ path)) as {
      default: { build?: { assetsInlineLimit?: number } };
    };
    expect(config.build?.assetsInlineLimit).toBe(0);
  });
});

describe('the source', () => {
  it('is read by these checks', () => {
    expect(sources['../index.html']).toContain('<div id="root">');
    expect(only(/\.css$/).length).toBeGreaterThan(0);
    expect(only(/\.css$/).every((file) => sources[file] !== '')).toBe(true);
  });

  // Style files apply in the order they are first imported, and a later one wins.
  it('imports the general style before any page, so page styles win', () => {
    const entry = sources['../src/main.tsx'] ?? '';
    const base = entry.indexOf("import './styles/base.css'");
    expect(base).toBeGreaterThan(0);
    expect(base).toBeLessThan(entry.indexOf("from './app.tsx'"));
  });

  it('has no styles inside the page', () => {
    expect(matching(/\sstyle=|<style[\s>]/, only(/\.(tsx|html|svg)$/))).toEqual([]);
  });

  it('has no "data:" addresses', () => {
    expect(matching(/(url\(\s*['"]?|(src|href)=['"{`]+)data:/)).toEqual([]);
  });

  it('loads no style, font, or image from another address', () => {
    expect(matching(/(url\(|@import)\s*['"]?(https?:)?\/\//, only(/\.css$/))).toEqual([]);
    expect(matching(/\ssrc=['"](https?:)?\/\//, only(/\.(tsx|html)$/))).toEqual([]);
    expect(matching(/<link[^>]+href=['"](https?:)?\/\//, only(/\.(tsx|html)$/))).toEqual([]);
  });
});
