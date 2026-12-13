import { readdir, stat } from 'node:fs/promises';

export async function fileMetrics(directory) {
  const entries = await readdir(directory, { withFileTypes: true });
  const sizes = await Promise.all(entries.map(async entry => {
    const filename = encodeURIComponent(entry.name);
    if (entry.isDirectory()) return fileMetrics(new URL(filename + '/', directory));
    return { files: 1, bytes: (await stat(new URL(filename, directory))).size };
  }));
  return sizes.reduce((sum, item) => ({ files: sum.files + item.files, bytes: sum.bytes + item.bytes }), { files: 0, bytes: 0 });
}
