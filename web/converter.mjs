import { sha256 } from '@noble/hashes/sha2.js';
import { caseFold } from 'unicode-case-folding';
import { BlobReader, BlobWriter, Uint8ArrayReader, ZipReader, ZipWriter } from '@zip.js/zip.js';

export const maxUpload = 32 * 1024 ** 2;
const maxExpanded = 128 * 1024 ** 2;
const quoted = String.raw`(?<quote>['"])(?<name>[^'"]+)\k<quote>`;
const imageValue = new RegExp(String.raw`^${quoted}(?:\s+(?<x>\d+)px\s+(?<y>\d+)px)?$`, 'i');
const color = /^#[0-9a-f]{6}$/i;
const tokens = /'(?:\\[\s\S]|[^'\\])*'|"(?:\\[\s\S]|[^"\\])*"|\/\*[\s\S]*?\*\//g;

function splitCss(text, delimiter) {
  const parts = [];
  let start = 0;
  for (const match of text.matchAll(new RegExp(`${tokens.source}|[${delimiter}]`, 'g'))) {
    if (match[0] !== delimiter) continue;
    parts.push(text.slice(start, match.index));
    start = match.index + 1;
  }
  parts.push(text.slice(start));
  return parts;
}

function parseCss(text) {
  const rules = new Map();
  for (const block of splitCss(text.replace(tokens, token => token.startsWith('/*') ? ' ' : token), '}')) {
    if (!block.trim()) continue;
    const brace = block.indexOf('{');
    const selector = block.slice(0, brace).trim();
    if (brace === -1 || !/^[\p{L}\p{N}_-]+$/u.test(selector)) {
      throw new Error(`unsupported CSS selector: ${selector}`);
    }
    const style = rules.get(selector) ?? new Map();
    rules.set(selector, style);
    for (const declaration of splitCss(block.slice(brace + 1), ';')) {
      if (!declaration.trim()) continue;
      const colon = declaration.indexOf(':');
      if (colon === -1) throw new Error(`invalid CSS declaration in ${selector}`);
      style.set(declaration.slice(0, colon).trim().toLowerCase(), declaration.slice(colon + 1).trim());
    }
  }
  return rules;
}

async function readEntry(entry) {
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

async function pack(theme, assets) {
  const zip = new ZipWriter(new BlobWriter('application/octet-stream'), {
    unixMode: 0o100644, useWebWorkers: false,
  });
  const manifest = new TextEncoder().encode(JSON.stringify(theme, null, 2) + '\n');
  await zip.add('theme.json', new Uint8ArrayReader(manifest));
  // PNGs already contain compressed image data.
  for (const name of [...assets.keys()].sort()) {
    await zip.add(name, new Uint8ArrayReader(assets.get(name)), { level: 0 });
  }
  return zip.close();
}

const pngHeader = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0x0d, 0x49, 0x48, 0x44, 0x52];
const stem = name => name.slice(0, -4).replace(/@[23]x$/i, '');
const isPng = name => /^[^/\\]+\.png$/i.test(name);
const states = [
  ['first', 'normal', '-tail', '-ios-background-image'],
  ['first', 'selected', '-tail-selected', '-ios-selected-background-image'],
  ['continued', 'normal', '', '-ios-group-background-image'],
  ['continued', 'selected', '-selected', '-ios-group-selected-background-image'],
];

export async function convert(file) {
  if (!/\.ktheme$/i.test(file.name)) throw new Error('.ktheme 파일을 선택하세요.');
  if (file.size > maxUpload) throw new Error('파일은 32 MiB 이하여야 합니다.');
  const zip = new ZipReader(new BlobReader(file));
  try {
    const entries = new Map();
    let count = 0;
    let total = 0;
    for await (const entry of zip.getEntriesGenerator()) {
      if (++count > 4096) throw new Error('ZIP contains more than 4096 entries');
      if (entry.directory) continue;
      const key = caseFold(entry.filename);
      if (entries.has(key)) throw new Error(`duplicate ZIP entry: ${entry.filename}`);
      entries.set(key, entry);
      total += entry.uncompressedSize;
      if (total > maxExpanded) throw new Error('ZIP expands beyond 128 MiB');
    }
    return await convertArchive(entries, file.name);
  } finally {
    await zip.close();
  }
}

async function convertArchive(entries, filename) {
  const css = entries.get('kakaotalktheme.css');
  if (!css) throw new Error('Required theme CSS is missing from the ZIP root');
  if (css.uncompressedSize > 1024 ** 2) throw new Error('CSS exceeds 1 MiB');
  const rules = parseCss(new TextDecoder('utf-8', { fatal: true }).decode(await readEntry(css)));
  const used = new Map();
  const warnings = [];
  const assets = new Map();
  const copied = new Map();
  let outputSize = 0;
  const get = (selector, key) => rules.get(selector)?.get(key);
  function mark(selector, key) {
    if (!used.has(selector)) used.set(selector, new Set());
    used.get(selector).add(key);
  }

  const imageReads = new Map();
  async function readPng(entry) {
    const original = entry.filename;
    const data = await readEntry(entry);
    if (data.length < 33 || pngHeader.some((byte, index) => data[index] !== byte)) {
      throw new Error(`invalid PNG header: ${original}`);
    }
    const header = new DataView(data.buffer, data.byteOffset, data.byteLength);
    const width = header.getUint32(16);
    const height = header.getUint32(20);
    if (!width || !height) throw new Error(`invalid PNG dimensions: ${original}`);
    return { data, width, height };
  }

  async function variants(name, target) {
    const kept = [];
    for (const [scale, suffix] of [[3, '@3x'], [2, '@2x'], [1, '']]) {
      const entry = entries.get(caseFold(`images/${stem(name)}${suffix}.png`));
      if (!entry) continue;
      const original = entry.filename;
      if (!imageReads.has(entry)) imageReads.set(entry, readPng(entry));
      const { data, width, height } = await imageReads.get(entry);
      const conflicts = kept.filter(image => Math.max(
        Math.abs(width * image.scale - image.width * scale),
        Math.abs(height * image.scale - image.height * scale),
      ) > scale * image.scale);
      if (conflicts.length) {
        warnings.push(`${original}: omitted because its logical size differs by more than 1 point from ${conflicts.map(image => image.original).join(', ')}.`);
        continue;
      }
      kept.push({ scale, width, height, original, data, destination: `images/${target}${suffix}.png` });
    }
    if (!kept.length) throw new Error(`no PNG variants for '${stem(name)}' in Images/`);
    return kept;
  }

  function saveImages(images) {
    for (const { original, destination, data } of images) {
      outputSize += data.length;
      if (outputSize > maxExpanded) throw new Error('Output images exceed 128 MiB');
      assets.set(destination, data);
      if (!copied.has(original)) copied.set(original, []);
      copied.get(original).push(destination);
    }
  }

  async function optionalImage(selector, key, target, value = get(selector, key)) {
    if (value === undefined) return undefined;
    const context = `${selector}.${key}`;
    const name = value.match(new RegExp(`^${quoted}$`))?.groups.name;
    if (!name || !isPng(name)) {
      warnings.push(`${context}: expected a quoted PNG basename, got ${JSON.stringify(value)}.`);
      return undefined;
    }
    let images;
    try {
      images = await variants(name, target);
    } catch (error) {
      warnings.push(`${context}: ${error.message}.`);
      return undefined;
    }
    saveImages(images);
    mark(selector, key);
    return `${target}.png`;
  }

  function manifest(key, label) {
    const selector = 'ManifestStyle';
    const value = get(selector, key);
    if (value === undefined) return null;
    const match = value.match(new RegExp(`^${quoted}$`));
    if (!match) throw new Error(`Manifest ${label}: expected a quoted string`);
    mark(selector, key);
    return match.groups.name;
  }

  const manifestName = manifest('-kakaotalk-theme-name', 'name');
  const sourceId = manifest('-kakaotalk-theme-id', 'ID');
  const dark = {};
  for (const [field, selector, key] of [
    ['primary', 'InputBarStyle-Chat', '-ios-send-normal-background-color'],
    ['accent', 'InputBarStyle-Chat', '-ios-button-normal-foreground-color'],
    ['bubble', 'BackgroundStyle-ChatRoom', 'background-color'],
    ['primaryText', 'MessageCellStyle-Send', '-ios-text-color'],
    ['receivedText', 'MessageCellStyle-Receive', '-ios-text-color'],
  ]) {
    const value = get(selector, key);
    if (color.test(value)) {
      dark[field] = value.toUpperCase();
      mark(selector, key);
    } else {
      warnings.push(`${field}: ${selector}.${key} absent or unsupported; field omitted.`);
    }
  }

  const bubbles = {};
  for (const [direction, selector, target] of [
    ['sent', 'MessageCellStyle-Send', 'bubble-sent'],
    ['received', 'MessageCellStyle-Receive', 'bubble-recv'],
  ]) {
    bubbles[direction] = {};
    for (const [group, state, suffix, key] of states) {
      const context = `${selector}.${key}`;
      const value = get(selector, key);
      if (value === undefined) {
        if (group === 'first' && state === 'normal') {
          throw new Error(`${context}: required bubble image is missing`);
        }
        warnings.push(`${context}: state omitted.`);
        continue;
      }
      const match = value.match(imageValue)?.groups;
      if (!match || !isPng(match.name)) {
        throw new Error(`${context}: expected a quoted PNG basename and optional x/y px`);
      }
      mark(selector, key);
      const images = await variants(match.name, target + suffix);
      saveImages(images);
      const width = Math.min(...images.map(image => Math.floor(image.width / image.scale)));
      const height = Math.min(...images.map(image => Math.floor(image.height / image.scale)));
      const left = match.x === undefined ? Math.floor((width - 1) / 2) : Number(match.x);
      const top = match.y === undefined ? Math.floor((height - 1) / 2) : Number(match.y);
      if (match.x === undefined) warnings.push(`${context}: no image coordinates; using the center.`);
      const right = width - left - 1;
      const bottom = height - top - 1;
      if (Math.min(left, top, right, bottom) < 0) {
        throw new Error(`${context}: stretch point is outside a PNG variant`);
      }
      const inset = group === 'first' ? '-ios-title-edgeinsets' : '-ios-group-title-edgeinsets';
      const paddingValue = get(selector, inset);
      let padding = [0, 0, 0, 0];
      if (paddingValue === undefined) {
        warnings.push(`${context}: no text insets; padding defaults to zero.`);
      } else {
        mark(selector, inset);
        const values = paddingValue.split(/\s+/);
        if (values.length !== 4 || values.some(item => !/^\d+px$/i.test(item))) {
          throw new Error(`${context}: expected four nonnegative px insets`);
        }
        const [padTop, padLeft, padBottom, padRight] = values.map(item => Number(item.slice(0, -2)));
        padding = [padTop, padRight, padBottom, padLeft];
        if (!padding.every(Number.isSafeInteger)) throw new Error(`${context}: insets are too large`);
      }
      bubbles[direction][group] ??= {};
      bubbles[direction][group][state] = {
        image: `${target}${suffix}.png`, stretch: [top, right, bottom, left], padding,
      };
    }
  }

  const light = { ...dark };
  if (light.primaryText) light.sentText = light.primaryText;
  for (const [field, keys] of [
    ['linkColor', ['-ios-link-color', '-ios-link-text-color']],
    ['timeColor', ['-ios-time-color']],
  ]) {
    for (const selector of ['MessageCellStyle-Receive', 'MessageCellStyle-Send']) {
      const key = keys.find(key => color.test(get(selector, key)));
      if (key === undefined) continue;
      light[field] = get(selector, key).toUpperCase();
      mark(selector, key);
      break;
    }
  }

  function optionalColor(selector, key, ...fields) {
    const value = get(selector, key);
    if (value === undefined) return;
    if (color.test(value)) {
      for (const field of fields) light[field] = value.toUpperCase();
      mark(selector, key);
    } else {
      warnings.push(`${selector}.${key}: expected a six-digit hex color.`);
    }
  }

  const fields = {};
  for (const [selector, imageField, colorField, target] of [
    ['BackgroundStyle-ChatRoom', 'chatBackgroundImage', 'chatBackground', 'chat-background'],
    ['MainViewStyle-Primary', 'listBackgroundImage', 'listBackground', 'list-background'],
  ]) {
    optionalColor(selector, 'background-color', colorField);
    const image = await optionalImage(selector, '-ios-background-image', target);
    if (image) fields[imageField] = image;
  }
  optionalColor('MainViewStyle-Primary', '-ios-text-color', 'ink');
  optionalColor('MainViewStyle-Primary', '-ios-description-text-color', 'muted');

  const profiles = get('DefaultProfileStyle', '-ios-profile-images');
  if (profiles !== undefined) {
    const pattern = new RegExp(quoted, 'g');
    const matches = [...profiles.matchAll(pattern)];
    if (!matches.length || /[^ ,\t\r\n]/.test(profiles.replace(pattern, ''))) {
      warnings.push('DefaultProfileStyle.-ios-profile-images: expected quoted PNG basenames.');
    } else {
      const avatars = [];
      for (const [index, match] of matches.entries()) {
        const image = await optionalImage('DefaultProfileStyle', '-ios-profile-images', `default-avatar-${index + 1}`, match[0]);
        if (image) avatars.push(image);
      }
      if (avatars.length) fields.defaultAvatars = avatars;
    }
  }

  for (const [tab, target] of [['friends', 'friends'], ['chats', 'chats'], ['more', 'settings']]) {
    for (const state of ['normal', 'selected']) {
      const image = await optionalImage('TabBarStyle-Main', `-ios-${tab}-${state}-icon-image`, `tab-${target}-${state}`);
      if (image) {
        fields.tabs ??= {};
        fields.tabs[target] ??= {};
        fields.tabs[target][state] = image;
      }
    }
  }

  optionalColor('BackgroundStyle-Passcode', 'background-color', 'lockBackground');
  optionalColor('PasscodeStyle', '-ios-keypad-text-normal-color', 'lockText', 'lockKeyText');
  for (const [selector, key, field, target] of [
    ['BackgroundStyle-Passcode', '-ios-background-image', 'lockBackgroundImage', 'lock-bg'],
    ['PasscodeStyle', '-ios-keypad-number-highlighted-image', 'lockKeyHighlightedImage', 'key-pressed'],
  ]) {
    const image = await optionalImage(selector, key, target);
    if (image) fields[field] = image;
  }

  const bullets = {};
  for (const [index, position] of ['first', 'second', 'third', 'fourth', 'fifth', 'sixth'].entries()) {
    for (const [state, prefix, suffix] of [['normal', '-ios-bullet-', ''], ['selected', '-ios-bullet-selected-', '-on']]) {
      const image = await optionalImage('PasscodeStyle', `${prefix}${position}-image`, `place-${index + 1}${suffix}`);
      if (image) {
        bullets[position] ??= {};
        bullets[position][state] = image;
      }
    }
  }
  for (const [position, fallback] of [['fifth', 'first'], ['sixth', 'second']]) {
    if (bullets[position] || bullets[fallback]) bullets[position] = { ...bullets[fallback], ...bullets[position] };
  }
  if (Object.keys(bullets).length) fields.lockBullets = bullets;

  if (manifestName === null) warnings.push('Manifest name absent; using the input filename stem.');
  if (sourceId === null) warnings.push('Manifest ID absent; deriving ID from the theme name.');
  const name = manifestName ?? filename.slice(0, -'.ktheme'.length);
  const rawId = sourceId ?? name;
  const slug = rawId.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'ktheme';
  let id = rawId;
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(rawId)) {
    const digest = sha256(new TextEncoder().encode(rawId));
    const suffix = Array.from(digest.subarray(0, 6), byte => byte.toString(16).padStart(2, '0')).join('');
    id = `${slug}-${suffix}`;
  }
  const unmapped = [];
  for (const [selector, style] of rules) {
    for (const [key, value] of style) {
      if (!used.get(selector)?.has(key)) unmapped.push([`${selector}.${key}`, value]);
    }
  }
  const theme = { format: 'v1', id, name, glass: true, tabText: false, light, dark, bubbles, ...fields };
  const report = {
    id,
    source_id: sourceId,
    copied_images: Object.fromEntries(copied),
    unmapped_entries: [...entries.values()].map(entry => entry.filename)
      .filter(name => name !== css.filename && !copied.has(name)).sort(),
    unmapped_css: Object.fromEntries(unmapped),
    warnings,
  };
  return { archive: await pack(theme, assets), report };
}
