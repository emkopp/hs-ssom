// Rules for dev's own domain name (docs/specs/002-custom-domain), read from the OpenTofu files.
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

// docs/specs/014-production. What prod.tftest.hcl cannot see from a root: what is not there.
describe('production', () => {
  const prod = () => read('infra/envs/prod/main.tf');

  it('has no analytics', () => {
    expect(prod()).not.toContain('modules/analytics');
  });

  it('uses its own name as the main address, with Amazon on', () => {
    expect(prod()).toMatch(/domain_name\s*=\s*"app\.hs-ssom\.org"/);
    expect(read('infra/envs/prod/variables.tf')).toMatch(
      /variable "domain_stage" \{[\s\S]*?default\s*=\s*"main"/,
    );
    expect(read('infra/envs/prod/variables.tf')).toMatch(
      /variable "amazon" \{[\s\S]*?default\s*=\s*true/,
    );
  });

  it('looks for an issued certificate for that name, except in a preview', () => {
    const lookup = block(prod(), 'data "aws_acm_certificate" "prod"');
    expect(lookup).toMatch(/count\s*=\s*var\.preview_only \? 0 : 1/);
    expect(lookup).toMatch(/region\s*=\s*"us-east-1"/);
    expect(lookup).toMatch(/statuses\s*=\s*\["ISSUED"\]/);
  });

  // data-model.md "Settings": a whole number that only goes up. 2 is the second release.
  it('says which versions can follow it', () => {
    expect(JSON.parse(read('infra/envs/prod/compatibility.json'))).toEqual({ level: 4 });
  });
});
