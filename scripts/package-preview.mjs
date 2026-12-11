
import {
  readFile,
  writeFile,
  mkdir,
  readdir,
} from 'node:fs/promises';

import { createHash } from 'node:crypto';
import { zipSync, unzipSync } from 'fflate';

const root = new URL('../', import.meta.url);

const packageJson = JSON.parse(
  await readFile(
    new URL('package.json', root),
    'utf8',
  ),
);

const version = packageJson.version;

const standaloneDir = new URL(
  'dist-standalone/',
  root,
);

const releasesDir = new URL(
  'releases/',
  root,
);

const releaseName =
  `Keizar-Digital-v${version}-Preview`;

const htmlName =
  `Keizar-Digital-v${version}.html`;

const zipName = `${releaseName}.zip`;

// Verify that the standalone build
// contains exactly one file.

const buildFiles = await readdir(
  standaloneDir,
);

if (
  buildFiles.length !== 1 ||
  buildFiles[0] !== 'index.html'
) {
  throw new Error(
    'Standalone build must contain only index.html. ' +
    `Found: ${buildFiles.join(', ')}`,
  );
}

// Read the files included in the preview.

const html = await readFile(
  new URL('index.html', standaloneDir),
);

const readme = await readFile(
  new URL('docs/OLVASS_EL.txt', root),
);

const testing = await readFile(
  new URL('docs/TESZTELES.txt', root),
);

const files = {
  [`${releaseName}/${htmlName}`]: html,
  [`${releaseName}/OLVASS_EL.txt`]: readme,
  [`${releaseName}/TESZTELES.txt`]: testing,
};

// Create the ZIP archive.

const archive = zipSync(files, {
  level: 9,
});

// Verify archive contents.

const extracted = unzipSync(archive);

if (
  Object.keys(extracted).length !==
  Object.keys(files).length
) {
  throw new Error(
    'ZIP verification failed: file count mismatch.',
  );
}

for (const [name, content] of Object.entries(files)) {
  if (
    !extracted[name] ||
    !Buffer.from(extracted[name]).equals(content)
  ) {
    throw new Error(
      `ZIP verification failed: ${name}`,
    );
  }
}

// Write the release files.

await mkdir(releasesDir, {
  recursive: true,
});

await writeFile(
  new URL(zipName, releasesDir),
  archive,
);

await writeFile(
  new URL(htmlName, releasesDir),
  html,
);

// Generate SHA-256 checksum.

const sha256 = createHash('sha256')
  .update(archive)
  .digest('hex');

await writeFile(
  new URL(`${zipName}.sha256`, releasesDir),
  `${sha256}  ${zipName}\n`,
  'utf8',
);

// Print packaging summary.

console.log('');
console.log('========================================');
console.log('Keizar Digital - Preview package');
console.log('========================================');
console.log(`Version: ${version}`);
console.log(`HTML: ${htmlName}`);
console.log(`HTML size: ${html.length} bytes`);
console.log(`ZIP: ${zipName}`);
console.log(`ZIP size: ${archive.length} bytes`);
console.log(`SHA-256: ${sha256}`);
console.log('ZIP verification: OK');
console.log('Output directory: releases/');
console.log('========================================');
