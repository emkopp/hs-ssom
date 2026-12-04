// Rules for dev's own domain name (specs/002-custom-domain), read from the OpenTofu files.
// They do not prove how AWS behaves.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const read = (path: string) => readFileSync(new URL(`../../${path}`, import.meta.url), 'utf8');
const dev = () => read('infra/envs/dev/main.tf');

/** The text of one block, from its opening line to the closing brace in the first column. */
function block(source: string, opening: string): string {
  const start = source.indexOf(opening);
  expect(start, `missing: ${opening}`).toBeGreaterThan(-1);
  return source.slice(start, source.indexOf('\n}\n', start));
}

describe("dev's domain stage", () => {
  // data-model.md, "Domain stage".
  it('is set once, to one of the three stages', () => {
    const settings = dev().match(/^\s*domain_stage\s*=\s*"[^"]*"/gm) ?? [];
    expect(settings).toHaveLength(1);
    expect(settings[0]).toMatch(/"(none|attached|main)"$/);
  });

  // So that dev can still be planned where no certificate has been issued.
  it('looks for the certificate only when the domain is used', () => {
    const lookup = block(dev(), 'data "aws_acm_certificate" "dev"');
    expect(lookup).toMatch(/count\s*=\s*local\.domain_stage == "none" \? 0 : 1/);
    expect(lookup).toMatch(/region\s*=\s*"us-east-1"/);
    expect(lookup).toMatch(/statuses\s*=\s*\["ISSUED"\]/);
  });

  // contracts/domain.md, "Sign-in settings": at "main" the domain is already the site.
  it('registers the domain as a second sign-in site only while attached', () => {
    expect(block(dev(), 'module "auth"')).toMatch(
      /additional_sites\s*=\s*local\.domain_stage == "attached" \?/,
    );
  });
});

describe('secure-connection rules', () => {
  // FR-008: the rule must not reach names below the site's own.
  it('does not apply them to subdomains', () => {
    const web = read('infra/modules/web/main.tf');
    expect(web).toMatch(/include_subdomains\s*=\s*false/);
    expect(web).not.toMatch(/include_subdomains\s*=\s*true/);
  });

  it('requires TLS 1.2 or later on the domain', () => {
    expect(read('infra/modules/web/main.tf')).toContain('"TLSv1.2_2021"');
  });
});
