// Release smoke test: is the site's config.json what the web app needs?
//
//   curl -fsS <site>/config.json | node scripts/check-config.ts
//
// It uses the same schema as the web app. The release logs are public, so it names what
// is wrong without printing the file.
import { runtimeConfigSchema } from '@hs-ssom/shared';
import { text } from 'node:stream/consumers';

let parsed: unknown;
try {
  parsed = JSON.parse(await text(process.stdin));
} catch {
  parsed = undefined;
}

const result = runtimeConfigSchema.safeParse(parsed);
if (result.success) {
  console.log('config.json is valid: ok');
} else {
  const fields = result.error.issues.map((issue) => issue.path.join('.') || 'the file');
  console.error(`config.json is not valid. Check: ${[...new Set(fields)].join(', ')}.`);
  process.exitCode = 1;
}
