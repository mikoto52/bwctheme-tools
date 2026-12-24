import { BlobReader, BlobWriter, Uint8ArrayReader, ZipWriter } from '@zip.js/zip.js';

export async function readEntry(entry) {
  const data = new Uint8Array(entry.uncompressedSize);
  let size = 0;
  const writer = new WritableStream({
    write(chunk) {
      if (size + chunk.length > data.length) throw new Error(`invalid ZIP entry size: ${entry.filename}`);
      data.set(chunk, size);
      size += chunk.length;
    },
  });
  await entry.getData(writer, { checkCrc32: true, useWebWorkers: false });
  if (size !== data.length) throw new Error(`invalid ZIP entry size: ${entry.filename}`);
  return data;
}

export async function packTheme(theme, assets, project) {
  const zip = new ZipWriter(new BlobWriter('application/octet-stream'), {
    unixMode: 0o100644, useWebWorkers: false,
  });
  async function addJson(name, data) {
    const bytes = new TextEncoder().encode(JSON.stringify(data, null, 2) + '\n');
    await zip.add(name, new Uint8ArrayReader(bytes));
  }
  await addJson('theme.json', theme);
  if (project !== undefined) await addJson('project.json', project);
  for (const name of [...assets.keys()].sort()) {
    const data = assets.get(name);
    const reader = data instanceof Blob ? new BlobReader(data) : new Uint8ArrayReader(data);
    await zip.add(name, reader, { level: 0 });
  }
  return zip.close();
}
