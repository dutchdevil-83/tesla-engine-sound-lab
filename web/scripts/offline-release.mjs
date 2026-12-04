import { createHash } from 'node:crypto';
import { readFile, readdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

const digest = data => createHash('sha256').update(data).digest('base64');

async function assetPaths(directory, prefix = '') {
  const entries = await readdir(directory, { withFileTypes: true });
  const result = [];
  for (const entry of entries) {
    const path = prefix + entry.name;
    if (entry.isDirectory()) result.push(...await assetPaths(join(directory, entry.name), path + '/'));
    else if (entry.isFile() && path !== 'sw.js') result.push(path);
  }
  return result.sort();
}

export async function writeRelease(directory) {
  const files = [];
  for (const path of await assetPaths(directory)) {
    files.push([path, 'sha256-' + digest(await readFile(join(directory, path)))]);
  }
  const template = await readFile(new URL('./service-worker.template.js', import.meta.url), 'utf8');
  const version = digest(template + JSON.stringify(files));
  const worker = template.replace('PRECACHE_RELEASE', () => JSON.stringify({ version, files }));
  await writeFile(join(directory, 'sw.js'), worker);
}
