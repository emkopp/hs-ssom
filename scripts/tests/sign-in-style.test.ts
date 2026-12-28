// The look of Cognito's sign-in pages, which OpenTofu sends as settings and image files
// (docs/specs/008-bright-flame-branding research R7). The pages cannot read the web app's style
// files, so the colors are stated twice; this keeps them in step.
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const repoRoot = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const read = (path: string) => readFileSync(join(repoRoot, path), 'utf8');
/** The same text, whatever line endings the computer checked it out with. */
const text = (path: string) => read(path).replaceAll('\r\n', '\n');

const MODULE = 'infra/modules/auth';
const settings = () => JSON.parse(read(`${MODULE}/branding/settings.json`)) as unknown;

/** The value at a path such as "components.form.borderRadius". */
function at(path: string): unknown {
  return path
    .split('.')
    .reduce<unknown>(
      (value, key) => (value as Record<string, unknown> | undefined)?.[key],
      settings(),
    );
}

const tokens = new Map(
  [...read('apps/web/src/styles/tokens.css').matchAll(/--color-([a-z-]+):\s*#([0-9a-f]{6})/g)].map(
    (match) => [match[1] as string, match[2] as string] as const,
  ),
);

/** A token's color the way Cognito writes it: "rrggbbaa", the last two being solid. */
function color(name: string) {
  const value = tokens.get(name);
  if (!value) throw new Error(`tokens.css has no --color-${name}`);
  return `${value}ff`;
}

describe('sign-in page settings', () => {
  it.each([
    ['categories.global.colorSchemeMode', 'LIGHT'],
    ['components.pageBackground.image.enabled', false],
    ['components.form.backgroundImage.enabled', false],
    ['components.form.borderRadius', 12],
    ['components.form.logo.enabled', true],
    ['components.form.logo.position', 'TOP'],
    ['components.form.logo.formInclusion', 'IN'],
    ['components.favicon.enabledTypes', ['SVG']],
    // Half a button's height, so its ends are fully round.
    ['componentClasses.buttons.borderRadius', 22],
    ['componentClasses.input.borderRadius', 8],
  ])('sets %s to %j', (path, value) => {
    expect(at(path)).toEqual(value);
  });

  const button = (kind: string, state: string) => `components.${kind}Button.lightMode.${state}`;

  it.each([
    ['components.pageBackground.lightMode.color', 'white'],
    ['components.form.lightMode.backgroundColor', 'white'],
    ['components.form.lightMode.borderColor', 'line'],
    [`${button('primary', 'defaults')}.backgroundColor`, 'deep-flame'],
    [`${button('primary', 'defaults')}.textColor`, 'white'],
    [`${button('primary', 'hover')}.backgroundColor`, 'deep-flame-dark'],
    [`${button('primary', 'hover')}.textColor`, 'white'],
    [`${button('primary', 'active')}.backgroundColor`, 'deep-flame-dark'],
    [`${button('primary', 'active')}.textColor`, 'white'],
    [`${button('secondary', 'defaults')}.backgroundColor`, 'white'],
    [`${button('secondary', 'defaults')}.borderColor`, 'deep-flame'],
    [`${button('secondary', 'defaults')}.textColor`, 'deep-flame'],
    [`${button('secondary', 'hover')}.backgroundColor`, 'peach'],
    ['componentClasses.link.lightMode.defaults.textColor', 'deep-flame'],
    ['componentClasses.link.lightMode.hover.textColor', 'deep-flame-dark'],
    ['componentClasses.focusState.lightMode.borderColor', 'ink'],
    ['componentClasses.input.lightMode.defaults.borderColor', 'field-line'],
    ['componentClasses.inputLabel.lightMode.textColor', 'ink'],
    ['components.pageText.lightMode.headingColor', 'ink'],
    ['components.pageText.lightMode.bodyColor', 'ink'],
    ['components.pageText.lightMode.descriptionColor', 'stone'],
    ['componentClasses.optionControls.lightMode.selected.backgroundColor', 'deep-flame'],
  ])('colors %s as the token %s', (path, token) => {
    expect(at(path)).toBe(color(token));
  });

  it('uses no color that is not a token', () => {
    const used = [...read(`${MODULE}/branding/settings.json`).matchAll(/"([0-9a-fA-F]{8})"/g)].map(
      (match) => match[1],
    );
    const allowed = new Set([...tokens.keys()].map(color));
    expect(used.length).toBeGreaterThan(0);
    expect(used.filter((value) => !allowed.has(value as string))).toEqual([]);
  });

  // The pages are light only, so settings for a dark appearance would never show.
  it('states nothing for a dark appearance', () => {
    expect(read(`${MODULE}/branding/settings.json`)).not.toContain('darkMode');
  });
});

describe('sign-in page images', () => {
  it.each([
    ['logo-full.svg', 'apps/web/src/assets/logo-full.svg'],
    ['favicon.svg', 'apps/web/public/favicon.svg'],
  ])('%s is the same file the web app uses, and small enough', (name, original) => {
    expect(text(`${MODULE}/branding/${name}`)).toBe(text(original));
    // Cognito takes at most 1,000,000 characters for a file, written as base64.
    expect(Buffer.from(read(`${MODULE}/branding/${name}`)).toString('base64').length).toBeLessThan(
      1_000_000,
    );
  });
});

describe('the sign-in module', () => {
  const resource = () => {
    const source = text(`${MODULE}/main.tf`);
    const start = source.indexOf('resource "aws_cognito_managed_login_branding" "web"');
    expect(start).toBeGreaterThan(-1);
    return source.slice(start, source.indexOf('\n}\n', start));
  };

  it('sends the settings file, in place of Cognito’s default look', () => {
    expect(resource()).toContain('branding/settings.json');
    expect(resource()).not.toContain('use_cognito_provided_values');
  });

  it.each([
    ['FORM_LOGO', 'logo-full.svg'],
    ['FAVICON_SVG', 'favicon.svg'],
  ])('sends %s from %s, for the light appearance', (category, file) => {
    const asset = resource()
      .split('asset {')
      .find((block) => block.includes(`"${category}"`));
    expect(asset).toContain(`branding/${file}`);
    expect(asset).toMatch(/color_mode\s*=\s*"LIGHT"/);
    expect(asset).toMatch(/extension\s*=\s*"SVG"/);
  });
});
