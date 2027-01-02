import { BlobReader, ZipReader } from '@zip.js/zip.js';
import { packTheme, readEntry } from './theme-archive.mjs';

export const palettes = {
  '공통': {
    primary: '대표 색', onPrimary: '대표 색 위 글자', primaryText: '강조 글자',
    accent: '포인트', background: '화면 배경', surface: '카드 배경', field: '입력칸',
    ink: '본문 글자', muted: '보조 글자', disabled: '비활성', danger: '오류',
    shadow: '그림자', shadowStrong: '진한 그림자',
  },
  '목록과 대화': {
    listBackground: '목록 배경', chatBackground: '대화 배경', bubble: '받은 말풍선',
    sentText: '보낸 글자', receivedText: '받은 글자', linkColor: '링크',
    timeColor: '시간', unreadColor: '읽지 않음', glassTint: '상단·하단 바 색', banner: '배너',
  },
  '하단 탭바': {
    tabBar: '탭바 배경', tabBarText: '일반 탭 아이콘·이름',
    tabBarSelectedText: '선택 탭 이름', tabBarPill: '선택 탭 아이콘 배경',
  },
  '잠금 화면': {
    lockBackground: '잠금 배경', lockText: '잠금 글자', lockKey: '숫자 키 배경',
    lockKeyText: '숫자 키 글자', lockDots: 'PIN 점',
  },
};

export const tabs = { friends: '친구', chats: '대화', more: '더보기' };
export const positions = ['first', 'second', 'third', 'fourth', 'fifth', 'sixth'];
export const states = { normal: '일반', selected: '선택' };
export const directions = { sent: '보낸 메시지', received: '받은 메시지' };
export const groups = { first: '첫 말풍선', continued: '연속 말풍선' };
export const edges = ['위', '오른쪽', '아래', '왼쪽'];
export const backgroundFields = {
  chatBackgroundImage: '대화방 배경',
  listBackgroundImage: '목록 배경',
  lockBackgroundImage: '잠금 화면 배경',
  lockKeyHighlightedImage: '눌린 숫자 키',
};

const MiB = 1024 ** 2;
const projectFormat = 'bwctheme-project-v1';
const assetPattern = /^([a-z0-9_-]{1,64})(?:@([23])x)?\.png$/;
const colorPattern = /^#(?:[a-f0-9]{6}|[a-f0-9]{8})$/i;
const pngHeader = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0x0d, 0x49, 0x48, 0x44, 0x52];

export const isColor = value => typeof value === 'string' && colorPattern.test(value);
export const isRecord = value => value !== null && typeof value === 'object' && !Array.isArray(value);

export function assetName(filename) {
  const match = filename.match(assetPattern);
  if (!match) throw new Error(`${filename} · PNG 파일 이름은 영문 소문자, 숫자, -, _와 @2x/@3x를 사용하세요.`);
  return { base: `${match[1]}.png`, scale: Number(match[2] ?? 1) };
}

export async function inspectImage(blob, filename) {
  const { base, scale } = assetName(filename);
  if (blob.size < 33 || blob.size > 20 * MiB) throw new Error(`${filename} · PNG 파일 크기가 올바르지 않습니다.`);
  const bytes = new Uint8Array(await blob.slice(0, 24).arrayBuffer());
  if (pngHeader.some((byte, index) => bytes[index] !== byte)) throw new Error(`${filename} · PNG 파일이 아닙니다.`);
  const header = new DataView(bytes.buffer);
  const width = header.getUint32(16);
  const height = header.getUint32(20);
  if (!width || !height || width > 4096 || height > 4096 || width * height > 8388608) {
    throw new Error(`${filename} · 한 변 4,096px, 전체 8,388,608픽셀까지 사용할 수 있습니다.`);
  }
  return { blob, base, scale, width, height };
}

export function assetGroups(assets) {
  const families = new Map();
  for (const [name, asset] of assets) {
    if (!families.has(asset.base)) families.set(asset.base, []);
    families.get(asset.base).push({ name, ...asset });
  }
  for (const variants of families.values()) variants.sort((a, b) => a.scale - b.scale);
  return families;
}

export function checkAssetBudget(assets, extraBytes = 0) {
  if (assets.size > 199) throw new Error('PNG는 199개까지 넣을 수 있습니다.');
  const size = [...assets.values()].reduce((total, asset) => total + asset.blob.size, extraBytes);
  if (size > 20 * MiB) throw new Error('테마의 압축을 푼 크기는 20 MiB 이하여야 합니다.');
}

const jsonSize = data => new TextEncoder().encode(JSON.stringify(data, null, 2) + '\n').byteLength;

export function assetReferences(theme) {
  const references = new Map();
  function add(value, field) {
    if (!value) return;
    if (!references.has(value)) references.set(value, []);
    references.get(value).push(field);
  }
  for (const key of Object.keys(backgroundFields)) add(theme[key], key);
  for (const tab of Object.keys(tabs)) {
    for (const state of Object.keys(states)) add(theme.tabs?.[tab]?.[state], `tabs.${tab}.${state}`);
  }
  for (const position of positions) {
    for (const state of Object.keys(states)) add(theme.lockBullets?.[position]?.[state], `lockBullets.${position}.${state}`);
  }
  if (Array.isArray(theme.defaultAvatars)) {
    theme.defaultAvatars.forEach((image, index) => add(image, `defaultAvatars[${index + 1}]`));
  }
  for (const direction of Object.keys(directions)) {
    for (const group of Object.keys(groups)) {
      for (const state of Object.keys(states)) {
        add(theme.bubbles?.[direction]?.[group]?.[state]?.image, `bubbles.${direction}.${group}.${state}`);
      }
    }
  }
  return references;
}

const defaultColors = {
  light: {
    primary: '#76679A', primaryText: '#76679A', onPrimary: '#FFFFFF',
    accent: '#76679A', background: '#F6F4F9', surface: '#FFFFFF',
    bubble: '#FFFFFF', field: '#ECE8F4', ink: '#2C2740',
    muted: '#8A84A0', disabled: '#D9D3E8', danger: '#E5484D',
    shadow: '#3376679A', shadowStrong: '#5976679A',
  },
  dark: {
    primary: '#8676B3', primaryText: '#B9ABDF', onPrimary: '#FFFFFF',
    accent: '#A493D6', background: '#1B1826', surface: '#2A2539',
    bubble: '#3D3655', field: '#221E30', ink: '#ECE9F5',
    muted: '#9C96B3', disabled: '#3A3450', danger: '#E5484D',
    shadow: '#66000000', shadowStrong: '#80000000',
  },
};

const colorFallbacks = {
  chatBackground: 'background', listBackground: 'background', glassTint: 'accent',
  linkColor: 'accent', lockDots: 'primary', banner: 'primary', unreadColor: 'primary',
  sentText: 'onPrimary', receivedText: 'ink', timeColor: 'muted', lockBackground: 'background',
  lockText: 'ink', lockKey: 'surface', lockKeyText: 'ink',
  tabBar: 'surface', tabBarText: 'muted', tabBarSelectedText: 'primaryText', tabBarPill: 'primary',
};

export function resolvePalette(theme, mode) {
  const custom = theme[mode] ?? {};
  const result = {};
  for (const [key, fallback] of Object.entries(defaultColors[mode])) {
    result[key] = isColor(custom[key]) ? custom[key] : fallback;
  }
  for (const [key, fallback] of Object.entries(colorFallbacks)) {
    result[key] = isColor(custom[key]) ? custom[key] : result[fallback];
  }
  return result;
}

function rgba(color) {
  const hex = color.slice(1);
  const [red, green, blue] = hex.slice(-6).match(/../g).map(channel => parseInt(channel, 16) / 255);
  return [red, green, blue, hex.length === 8 ? parseInt(hex.slice(0, 2), 16) / 255 : 1];
}

function luminance([red, green, blue]) {
  const linear = intensity => intensity <= 0.04045 ? intensity / 12.92 : ((intensity + 0.055) / 1.055) ** 2.4;
  return 0.2126 * linear(red) + 0.7152 * linear(green) + 0.0722 * linear(blue);
}

function contrast(a, b) {
  return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
}

function composite(color, background) {
  const alpha = color[3];
  return background.map((value, index) => color[index] * alpha + value * (1 - alpha));
}

function tabBarWarnings(theme, mode) {
  if (!Object.keys(colorFallbacks).some(key => key.startsWith('tabBar') && isColor(theme[mode]?.[key]))) return [];
  const colors = Object.fromEntries(Object.entries(resolvePalette(theme, mode)).map(([key, value]) => [key, rgba(value)]));
  const differs = (a, b) => colors[a].some((value, index) => value !== colors[b][index]);
  const background = composite(colors.background, rgba(defaultColors[mode].background).slice(0, 3));
  const bar = composite(colors.tabBar, background);
  const pill = composite(colors.tabBarPill, bar);
  const barChanged = differs('tabBar', 'surface');
  const pairs = [
    ['tabBarText', 'muted', 'tabBarText', bar, 3],
    ['tabBarSelectedText', 'primaryText', 'tabBarSelectedText', bar, 4.5],
    ['tabBarPill', 'primary', 'onPrimary', pill, 3],
  ];
  const warnings = [];
  for (const [key, fallback, foreground, backdrop, minimum] of pairs) {
    if (!barChanged && !differs(key, fallback)) continue;
    const color = colors[foreground];
    const ratio = color[3] === 1 ? contrast(luminance(color), luminance(backdrop)) : 0;
    if (ratio < minimum) warnings.push(`${mode}.${key} · 대비가 낮습니다 (${ratio.toFixed(2)}:1, 권장 ${minimum}:1).`);
  }
  return warnings;
}

function contrastWarnings(mode, palette) {
  const pairs = [
    ['ink', 'background', 4.5],
    ['ink', 'surface', 4.5],
    ['primaryText', 'background', 4.5],
    ['muted', 'background', 3],
    ['onPrimary', 'primary', 3],
    ['timeColor', 'chatBackground', 3],
    ['lockText', 'lockBackground', 4.5],
    ['lockKeyText', 'lockKey', 4.5],
  ];
  const warnings = [];
  for (const [text, background, minimum] of pairs) {
    if (!isColor(palette[text]) || !isColor(palette[background])) continue;
    const a = rgba(palette[text]);
    const b = rgba(palette[background]);
    if (a[3] !== 1 || b[3] !== 1) continue;
    const ratio = contrast(luminance(a), luminance(b));
    if (ratio < minimum) warnings.push(`${mode} · ${text}와 ${background}의 대비가 낮습니다 (${ratio.toFixed(2)}:1, 권장 ${minimum}:1).`);
  }
  return warnings;
}

export function validateTheme(theme, assets) {
  const errors = [];
  const warnings = [];
  const families = assetGroups(assets);
  const references = assetReferences(theme);
  const inRange = value => Number.isInteger(value) && value >= 0 && value <= 2048;
  for (const key of ['id', 'name']) {
    if (theme[key] !== undefined && (typeof theme[key] !== 'string' || Array.from(theme[key]).length > 100)) {
      errors.push(`${key}는 100자 이하의 문자열이어야 합니다.`);
    }
  }
  if (theme.colorSet !== undefined && !['both', 'light', 'dark'].includes(theme.colorSet)) errors.push('지원하는 화면 모드를 선택하세요.');
  for (const key of ['glass', 'tabText']) {
    if (theme[key] !== undefined && typeof theme[key] !== 'boolean') errors.push(`${key}의 사용 여부를 선택하세요.`);
  }
  for (const mode of ['light', 'dark']) {
    if (theme.colorSet === undefined || theme.colorSet === 'both' || theme.colorSet === mode) {
      warnings.push(...contrastWarnings(mode, theme[mode] ?? {}), ...tabBarWarnings(theme, mode));
    }
    for (const key of Object.values(palettes).flatMap(Object.keys)) {
      const value = theme[mode]?.[key];
      if (value !== undefined && !isColor(value)) errors.push(`${mode}.${key} · #RRGGBB 또는 #AARRGGBB를 입력하세요.`);
    }
  }
  if (theme.defaultAvatars?.length > 64) errors.push('기본 프로필은 64개까지 지정할 수 있습니다.');
  for (const [name, usedBy] of references) {
    if (!families.has(name)) errors.push(`${usedBy.join(', ')} · ${name} 파일이 없습니다.`);
  }
  for (const [name, variants] of families) {
    const [first] = variants;
    if (variants.some(({ width, height, scale }) =>
      width % scale || height % scale || width * first.scale !== first.width * scale || height * first.scale !== first.height * scale,
    )) warnings.push(`${name} · 배율별 PNG의 1× 기준 크기가 서로 다를 수 있습니다. 기기마다 표시 크기가 달라질 수 있습니다.`);
    if (!references.has(name)) warnings.push(`${name} · 사용 중인 항목이 없습니다.`);
  }

  for (const direction of Object.keys(directions)) {
    for (const group of Object.keys(groups)) {
      for (const state of Object.keys(states)) {
        const bubble = theme.bubbles?.[direction]?.[group]?.[state];
        if (!bubble) continue;
        const label = `${directions[direction]} / ${groups[group]} / ${states[state]}`;
        for (const key of ['radius', 'borderWidth']) {
          if (bubble[key] !== undefined && !inRange(bubble[key])) errors.push(`${label} · ${key}는 0–2048의 정수여야 합니다.`);
        }
        for (const key of ['fill', 'border']) {
          if (bubble[key] !== undefined && !isColor(bubble[key])) errors.push(`${label} · ${key} 색상 형식이 올바르지 않습니다.`);
        }
        if (Object.hasOwn(bubble, 'image') && !bubble.image) errors.push(`${label} · 말풍선 PNG를 선택하세요.`);
        if (bubble.image && ['radius', 'borderWidth', 'fill', 'border'].some(key => bubble[key] !== undefined)) {
          errors.push(`${label} · 그림 또는 모양 중 하나만 선택하세요.`);
        }
        for (const key of ['stretch', 'padding']) {
          const value = bubble[key];
          if (value === undefined && (key !== 'stretch' || !bubble.image)) continue;
          if (!Array.isArray(value) || value.length !== 4 || !value.every(inRange)) {
            errors.push(`${label} · ${key}는 0–2048 범위의 숫자 네 개가 필요합니다.`);
          }
        }
        const variant = families.get(bubble.image)?.[0];
        if (variant && Array.isArray(bubble.stretch) && bubble.stretch.length === 4 && bubble.stretch.every(inRange)) {
          const [top, right, bottom, left] = bubble.stretch;
          if (top + bottom >= variant.height / variant.scale || right + left >= variant.width / variant.scale) {
            errors.push(`${label} · 늘릴 가운데 영역이 남도록 가장자리 값을 줄이세요.`);
          }
        }
      }
    }
  }
  try {
    const size = jsonSize(theme);
    if (size > 256 * 1024) throw new Error('theme.json은 256 KiB 이하여야 합니다.');
    checkAssetBudget(assets, size);
  } catch (error) {
    errors.push(error.message);
  }
  return { errors, warnings };
}

function validateStructure(theme) {
  if (!isRecord(theme) || theme.format !== 'v1') throw new Error('v1 형식의 theme.json을 찾을 수 없습니다.');
  for (const key of ['light', 'dark', 'tabs', 'lockBullets', 'bubbles']) {
    if (theme[key] !== undefined && !isRecord(theme[key])) throw new Error(`${key} 설정의 구조가 올바르지 않습니다.`);
  }
  for (const [parent, keys] of [[theme.tabs, Object.keys(tabs)], [theme.lockBullets, positions], [theme.bubbles, Object.keys(directions)]]) {
    for (const key of keys) {
      if (parent?.[key] !== undefined && !isRecord(parent[key])) throw new Error(`${key} 설정의 구조가 올바르지 않습니다.`);
    }
  }
  for (const direction of Object.keys(directions)) {
    for (const group of Object.keys(groups)) {
      const entry = theme.bubbles?.[direction]?.[group];
      if (entry !== undefined && !isRecord(entry)) throw new Error(`${direction}.${group} 설정의 구조가 올바르지 않습니다.`);
      for (const state of Object.keys(states)) {
        if (entry?.[state] !== undefined && !isRecord(entry[state])) throw new Error(`${state} 말풍선의 구조가 올바르지 않습니다.`);
      }
    }
  }
  if (theme.defaultAvatars !== undefined && !Array.isArray(theme.defaultAvatars)) throw new Error('기본 프로필 목록의 구조가 올바르지 않습니다.');
}

export async function openProject(file) {
  if (file.size > 32 * MiB) throw new Error('가져올 파일은 32 MiB 이하여야 합니다.');
  const zip = new ZipReader(new BlobReader(file));
  const assets = new Map();
  const entries = new Map();
  let count = 0;
  let declaredSize = 0;
  try {
    for await (const entry of zip.getEntriesGenerator()) {
      if (++count > 512) throw new Error('ZIP 항목 수가 너무 많습니다.');
      const name = entry.filename;
      if (name.startsWith('__MACOSX/') || name.split('/').at(-1) === '.DS_Store') continue;
      if (entry.directory && name === 'images/') continue;
      if (entries.has(name)) throw new Error(`${name} · ZIP에 같은 이름의 파일이 있습니다.`);
      if (name !== 'theme.json' && name !== 'project.json') {
        if (!name.startsWith('images/') || entry.directory) throw new Error(`${name} · 지원하지 않는 ZIP 항목입니다.`);
        assetName(name.slice('images/'.length));
      } else if (entry.uncompressedSize > 256 * 1024) {
        throw new Error(`${name} · 256 KiB 이하여야 합니다.`);
      }
      entries.set(name, entry);
      declaredSize += entry.uncompressedSize;
      if (entries.size > 201 || declaredSize > 20 * MiB + 256 * 1024) throw new Error('ZIP의 파일 수 또는 압축 해제 크기 한도를 초과했습니다.');
    }
    async function readJson(name) {
      const entry = entries.get(name);
      if (!entry) return undefined;
      try {
        return JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(await readEntry(entry)));
      } catch {
        throw new Error(`${name}을 읽을 수 없습니다.`);
      }
    }
    const theme = await readJson('theme.json');
    if (isRecord(theme?.tabs) && Object.hasOwn(theme.tabs, 'settings')) {
      if (theme.tabs.more === undefined) theme.tabs.more = theme.tabs.settings;
      delete theme.tabs.settings;
    }
    validateStructure(theme);
    const project = await readJson('project.json');
    if (entries.has('project.json') && project?.format !== projectFormat) throw new Error('지원하지 않는 작업 프로젝트 버전입니다.');
    for (const [path, entry] of entries) {
      if (!path.startsWith('images/')) continue;
      const name = path.slice('images/'.length);
      const blob = new Blob([await readEntry(entry)], { type: 'image/png' });
      assets.set(name, await inspectImage(blob, name));
    }
    checkAssetBudget(assets, jsonSize(theme));
    return { theme, assets, preview: project?.preview };
  } finally {
    await zip.close();
  }
}

export async function fromConversion({ theme, assets: converted }) {
  const assets = new Map();
  for (const [path, bytes] of converted) {
    const filename = path.slice('images/'.length);
    const blob = new Blob([bytes], { type: 'image/png' });
    assets.set(filename, await inspectImage(blob, filename));
  }
  const size = jsonSize(theme);
  if (size > 256 * 1024) throw new Error('변환한 theme.json은 256 KiB 이하여야 프로젝트에서 열 수 있습니다.');
  checkAssetBudget(assets, size);
  return { theme, assets };
}

export async function saveProject(theme, assets, preview) {
  const size = jsonSize(theme);
  if (size > 256 * 1024) throw new Error('theme.json은 256 KiB 이하여야 합니다.');
  checkAssetBudget(assets, size);
  return packTheme(theme, zipAssets(assets), { format: projectFormat, preview });
}

export async function exportTheme(theme, assets) {
  const archive = await packTheme(theme, zipAssets(assets));
  if (archive.size > 10 * MiB) throw new Error('.bwctheme 파일은 압축한 상태에서 10 MiB 이하여야 합니다.');
  return archive;
}

function zipAssets(assets) {
  return new Map([...assets].map(([name, asset]) => [`images/${name}`, asset.blob]));
}
