// The headers that CloudFront adds to every page, read from the OpenTofu file that sets them,
// so the tests always run under the site's real security rules.
import { readFileSync } from 'node:fs';

const source = new URL('../../infra/modules/web/main.tf', import.meta.url);

function found(text: string, pattern: RegExp, what: string): string {
  const value = pattern.exec(text)?.[1];
  if (value === undefined) throw new Error(`infra/modules/web/main.tf: ${what} was not found.`);
  return value;
}

/** `origins` gives the addresses that OpenTofu fills in, by variable name. */
export function securityHeaders(origins: Record<string, string[]>): Record<string, string> {
  const file = readFileSync(source, 'utf8');
  const list = found(
    file,
    /content_security_policy = join\("; ", \[\n([\s\S]*?)\n\s*\]\)/,
    'the content security policy',
  );
  const rules = [...list.matchAll(/^\s*"(.*)",$/gm)].map(([, rule = '']) =>
    // For example: connect-src ${join(" ", concat(["'self'"], var.auth_origins))}
    rule.replace(
      /\$\{join\(" ", concat\(\["([^"]*)"\], ([^)]*)\)\)\}/g,
      (_, first: string, variables: string) =>
        [
          first,
          ...variables.split(', ').flatMap((name) => {
            const known = origins[name.replace(/^var\./, '')];
            if (!known) throw new Error(`No address is given for ${name}.`);
            return known;
          }),
        ].join(' '),
    ),
  );
  if (rules.length !== list.trim().split('\n').length || rules.join().includes('${')) {
    throw new Error('The content security policy is written in a way this does not understand.');
  }
  return {
    'content-security-policy': rules.join('; '),
    'referrer-policy': found(file, /referrer_policy = "([^"]+)"/, 'the referrer policy'),
    'x-frame-options': found(file, /frame_option = "([^"]+)"/, 'the frame option'),
    'x-content-type-options': 'nosniff',
  };
}
