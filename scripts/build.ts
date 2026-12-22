// Builds one zip per Lambda function with esbuild (constitution IX.4).
// Run: node scripts/build.ts
//
// "ARM64 (Graviton)" is a setting on the Lambda function in OpenTofu. The JavaScript bundle
// is the same on any processor, but compiled add-ons are not, so they are refused here.
//
// The zips are reproducible: the same source gives the same bytes. OpenTofu compares a hash
// of each zip, so unchanged code does not show up as a change in a plan.
import { build } from 'esbuild';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { crc32, deflateRawSync } from 'node:zlib';

export const lambdaFunctions = [
  { name: 'notes', entry: 'apps/api/src/routes/notes/lambda.ts' },
  { name: 'people', entry: 'apps/api/src/routes/me/lambda.ts' },
  { name: 'admin', entry: 'apps/api/src/routes/admin/lambda.ts' },
  { name: 'class-delete', entry: 'apps/api/src/routes/class-delete/lambda.ts' },
  { name: 'courses', entry: 'apps/api/src/routes/courses/lambda.ts' },
  { name: 'post-confirmation', entry: 'apps/api/src/triggers/post-confirmation/handler.ts' },
  { name: 'probe', entry: 'apps/api/src/jobs/probe/handler.ts' },
  { name: 'analytics', entry: 'apps/api/src/jobs/analytics/handler.ts' },
];

/**
 * Local-only code verifies sign-in tokens in a different way from AWS and must never ship.
 * Compiled add-ons (.node files) would be built for this machine's processor.
 */
export function assertAllowedInputs(inputs: string[]): void {
  for (const input of inputs) {
    const path = input.replaceAll('\\', '/');
    if (/(^|\/)apps\/api\/src\/local\//.test(path)) {
      throw new Error(`Refusing to bundle local-only code: ${path}`);
    }
    if (path.endsWith('.node')) {
      throw new Error(`Refusing to bundle a compiled add-on: ${path}`);
    }
  }
}

// MS-DOS date for 1 January 1980, the earliest a zip can hold. Fixed for reproducibility.
const ZIP_DATE = 0x21;

export function createZip(files: { name: string; data: Buffer }[]): Buffer {
  const parts: Buffer[] = [];
  const directory: Buffer[] = [];
  let offset = 0;

  for (const file of files) {
    const name = Buffer.from(file.name, 'utf8');
    const compressed = deflateRawSync(file.data, { level: 9 });

    // Fields shared by the local file header and the central directory entry.
    const shared = Buffer.alloc(26);
    shared.writeUInt16LE(20, 0); // version needed to extract
    shared.writeUInt16LE(0x0800, 2); // names are UTF-8
    shared.writeUInt16LE(8, 4); // deflate
    shared.writeUInt16LE(0, 6); // time
    shared.writeUInt16LE(ZIP_DATE, 8);
    shared.writeUInt32LE(crc32(file.data), 10);
    shared.writeUInt32LE(compressed.length, 14);
    shared.writeUInt32LE(file.data.length, 18);
    shared.writeUInt16LE(name.length, 22);

    const local = Buffer.alloc(4);
    local.writeUInt32LE(0x04034b50, 0);
    parts.push(local, shared, name, compressed);

    const central = Buffer.alloc(6);
    central.writeUInt32LE(0x02014b50, 0);
    central.writeUInt16LE(0x0314, 4); // made by: Unix, so the permissions below apply
    const tail = Buffer.alloc(14);
    tail.writeUInt32LE((0o100644 << 16) >>> 0, 6); // readable by the Lambda runtime
    tail.writeUInt32LE(offset, 10);
    directory.push(central, shared, tail, name);

    offset += local.length + shared.length + name.length + compressed.length;
  }

  const centralDirectory = Buffer.concat(directory);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(files.length, 8);
  end.writeUInt16LE(files.length, 10);
  end.writeUInt32LE(centralDirectory.length, 12);
  end.writeUInt32LE(offset, 16);
  return Buffer.concat([...parts, centralDirectory, end]);
}

export interface BundleOptions {
  name: string;
  entry: string;
  outDir: string;
  /** Paths inside the bundle are recorded relative to this folder. */
  root: string;
}

export async function bundleFunction(options: BundleOptions) {
  const zipPath = join(options.outDir, `${options.name}.zip`);
  // Remove any earlier zip first, so a failed build cannot leave a stale one to deploy.
  rmSync(zipPath, { force: true });

  const result = await build({
    absWorkingDir: options.root,
    entryPoints: [options.entry],
    bundle: true,
    platform: 'node',
    target: 'node24',
    format: 'esm',
    minify: true,
    sourcemap: false,
    legalComments: 'none',
    // Some dependencies still call require(), which ES modules do not define.
    banner: {
      js: "import { createRequire } from 'node:module'; const require = createRequire(import.meta.url);",
    },
    outfile: 'index.mjs',
    write: false,
    metafile: true,
    logLevel: 'silent',
  });

  // The metafile lists every source file that went into the bundle.
  assertAllowedInputs(Object.keys(result.metafile.inputs));

  const output = result.outputFiles[0];
  if (!output) throw new Error(`esbuild produced no output for ${options.name}`);
  const zip = createZip([{ name: 'index.mjs', data: Buffer.from(output.contents) }]);
  mkdirSync(options.outDir, { recursive: true });
  writeFileSync(zipPath, zip);
  return { zipPath, sha256: createHash('sha256').update(zip).digest('hex') };
}

async function main(): Promise<void> {
  const root = join(dirname(fileURLToPath(import.meta.url)), '..');
  const outDir = join(root, 'dist', 'lambda');
  for (const { name, entry } of lambdaFunctions) {
    if (!existsSync(join(root, entry))) {
      // The functions are added by later tasks. OpenTofu fails if a zip it needs is
      // missing, so a skipped function cannot be deployed by mistake.
      rmSync(join(outDir, `${name}.zip`), { force: true });
      console.log(`skipped ${name}: ${entry} does not exist yet`);
      continue;
    }
    const { sha256 } = await bundleFunction({ name, entry, outDir, root });
    console.log(`built ${name}.zip ${sha256.slice(0, 12)}`);
  }
}

// Run only when executed directly, not when imported by tests.
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  await main();
}
