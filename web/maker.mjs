import {
  assetGroups, assetReferences, backgroundFields, checkAssetBudget, directions, edges, exportTheme, fromConversion, groups,
  inspectImage, isColor, openProject, palettes, positions, saveProject, states, tabs, validateTheme,
} from './maker-project.mjs';
import { convertLocally } from './conversion-client.mjs';
import { createPreview } from './maker-preview.mjs';

const editor = document.querySelector('#editor');
const nav = document.querySelector('#editor-nav');
const status = document.querySelector('#maker-status');
const openInput = document.querySelector('#open-project');
const importReport = document.querySelector('#import-report');
const importSummary = document.querySelector('#import-report-summary');
const importWarnings = document.querySelector('#import-warnings');
const importReportLink = document.querySelector('#import-report-download');
const saveButton = document.querySelector('#save-project');
const exportButton = document.querySelector('#export-theme');
const download = document.querySelector('#download-project');
const themeDownload = document.querySelector('#download-theme');
const checkSummary = document.querySelector('#check-summary');
const exportStatus = document.querySelector('#export-status');
const editorSections = new Map();
const checkList = document.querySelector('#check-list');
const previewFrame = document.querySelector('#preview-frame');
const previewKeys = document.querySelector('#preview-keys');
const previewHint = document.querySelector('#preview-hint');
const expandButton = document.querySelector('#preview-expand');
const paintPreview = createPreview(previewFrame, showPreviewLinks);
const previewScreens = ['room', 'friends', 'chats', 'more', 'lock', 'pc'];
const previewChoices = {
  screen: document.querySelector('#preview-screen'),
  mode: document.querySelector('#preview-mode'),
};
const selectedToggle = document.querySelector('#preview-selected');
const previewSelection = document.querySelector('#preview-selection');

let theme = { format: 'v1' };
let assets = new Map();
let families = new Map();
let colorMode = 'light';
let preview = { screen: 'room', mode: 'light', selected: false };
let nextId = 0;
let previewPending = false;
let sentFamilies;
let checkPending = false;
const imageUrls = new Map();

function node(tag, text, className) {
  const element = document.createElement(tag);
  if (text !== undefined) element.textContent = text;
  if (className) element.className = className;
  return element;
}

function button(text, action, className = 'secondary') {
  const element = node('button', text, className);
  element.type = 'button';
  element.addEventListener('click', action);
  return element;
}

function read(path) {
  return path.reduce((value, part) => value?.[part], theme);
}

function write(path, value, object = theme) {
  const [key, ...rest] = path;
  if (rest.length) {
    write(rest, value, object[key] ??= {});
    if (!Object.keys(object[key]).length) delete object[key];
  } else if (value === undefined) {
    delete object[key];
  } else {
    object[key] = value;
  }
}

function clearDownload(link = download) {
  if (link.hasAttribute('href')) URL.revokeObjectURL(link.href);
  link.removeAttribute('href');
  link.hidden = true;
}

function change() {
  clearDownload();
  clearDownload(themeDownload);
  exportStatus.textContent = '';
  setStatus('');
  queuePreview();
  queueChecks();
}

function bind(path) {
  return value => {
    write(path, value);
    change();
  };
}

function markField(element, path, caption) {
  element.dataset.field = path.join('.');
  element.dataset.caption = caption;
  element.tabIndex = -1;
  return element;
}

function field(label, input) {
  const wrap = node('div', undefined, 'control');
  input.id ||= `maker-field-${++nextId}`;
  const title = node('label', label);
  title.htmlFor = input.id;
  wrap.append(title, input);
  return wrap;
}

function fieldset(label, content) {
  const box = node('fieldset');
  box.append(node('legend', label), ...content);
  return box;
}

function select(options, current, update) {
  const input = node('select');
  for (const [value, label] of options) input.append(new Option(label, value));
  input.value = String(current ?? '');
  input.addEventListener('change', () => update(input.value));
  return input;
}

function textInput(current, update, { placeholder = '', maxLength, numeric = false } = {}) {
  const input = node('input');
  input.type = 'text';
  input.value = current ?? '';
  input.placeholder = placeholder;
  if (maxLength !== undefined) input.maxLength = maxLength;
  if (numeric) input.inputMode = 'numeric';
  input.addEventListener('input', () => {
    const value = input.value.trim();
    update(value === '' ? undefined : numeric && /^\d+$/.test(value) ? Number(value) : value);
  });
  return input;
}

function grid(items) {
  const container = node('div', undefined, 'field-grid');
  container.append(...items);
  return container;
}

function colorField(label, path) {
  const text = textInput(read(path), value => {
    bind(path)(value);
    sync();
  }, { placeholder: '앱 기본값' });
  const picker = node('input');
  picker.type = 'color';
  picker.setAttribute('aria-label', `${label} 색 선택`);
  const alpha = node('input');
  alpha.type = 'range';
  alpha.min = '0';
  alpha.max = '100';
  alpha.setAttribute('aria-label', `${label} 불투명도`);
  const percent = node('output');
  function sync() {
    const value = text.value.trim();
    const valid = isColor(value);
    text.setAttribute('aria-invalid', String(Boolean(value) && !valid));
    picker.value = valid ? `#${value.slice(-6)}` : '#777777';
    alpha.value = valid && value.length === 9 ? Math.round(parseInt(value.slice(1, 3), 16) * 100 / 255) : 100;
    percent.value = `${alpha.value}%`;
  }
  function updateColor() {
    const opacity = Number(alpha.value);
    const prefix = opacity === 100 ? '' : Math.round(opacity * 255 / 100).toString(16).padStart(2, '0');
    text.value = `#${prefix}${picker.value.slice(1)}`.toUpperCase();
    bind(path)(text.value);
    percent.value = `${opacity}%`;
    text.setAttribute('aria-invalid', 'false');
  }
  picker.addEventListener('input', updateColor);
  alpha.addEventListener('input', updateColor);
  sync();
  const group = markField(field(label, text), path, label);
  group.classList.add('color-field');
  const row = node('div', undefined, 'color-row');
  row.append(picker, text, alpha, percent);
  group.append(row);
  return group;
}

function imageSelect(current, update) {
  const options = [['', '이미지 없음'], ...Array.from(families.keys()).sort().map(name => [name, name])];
  if (current && !families.has(current)) options.push([current, `${current} (파일 없음)`]);
  return select(options, current, value => update(value || undefined));
}

const imageNames = {
  chatBackgroundImage: 'chat-background', listBackgroundImage: 'list-background',
  lockBackgroundImage: 'lock-background', lockKeyHighlightedImage: 'lock-key-pressed',
};

function filenameFor(base, scale) {
  return base.replace(/\.png$/, scale === 1 ? '.png' : `@${scale}x.png`);
}

function logicalSize(image) {
  return [image.width / image.scale, image.height / image.scale];
}

async function checkedImage(file, name) {
  const image = await inspectImage(file, name);
  try {
    const bitmap = await createImageBitmap(file);
    bitmap.close();
  } catch {
    throw new Error(`${file.name} · PNG 이미지를 열 수 없습니다.`);
  }
  return image;
}

function storageName(current, preferred) {
  if (current && families.has(current) && (assetReferences(theme).get(current)?.length ?? 0) <= 1) return current;
  let name = `${preferred}.png`;
  for (let index = 2; families.has(name); index++) name = `${preferred}-${index}.png`;
  return name;
}

function imageCard({ label, path, current, update, preferred, size, refresh = () => renderSection('images') }) {
  const card = node('article', undefined, 'image-card');
  if (path) markField(card, path, label);
  const variants = families.get(current) ?? [];
  const thumb = node('label', undefined, 'slot-thumb');
  thumb.setAttribute('aria-hidden', 'true');
  const image = resolveImage(current);
  if (image) {
    const picture = node('img');
    picture.src = image.url;
    picture.alt = '';
    picture.loading = 'lazy';
    thumb.append(picture);
  } else {
    thumb.textContent = '+';
  }
  const info = node('div');
  info.append(node('h4', label), node('p', current
    ? `${current} · ${variants.length ? variants.map(variant => `${variant.scale}×`).join(' / ') : '파일 없음'}`
    : size ? `권장 ${size} px (1×)` : '앱 기본 이미지 사용', 'slot-note'));
  const upload = node('input', undefined, 'sr-only');
  upload.type = 'file';
  upload.id = `maker-field-${++nextId}`;
  thumb.htmlFor = upload.id;
  upload.multiple = true;
  upload.setAttribute('aria-label', `${label} PNG 첨부`);
  const control = node('label', image ? 'PNG 교체' : 'PNG 첨부', 'maker-button secondary slot-upload');
  control.append(upload);
  const localStatus = node('p', undefined, 'slot-status');
  localStatus.setAttribute('role', 'status');

  function apply(name) {
    update(name);
    change();
    refresh();
  }

  function add(files, scale) {
    if (!files.length) return;
    operation('이미지를 확인하는 중…', async () => {
      const base = storageName(current, preferred);
      const next = new Map(assets);
      const incoming = new Map();
      for (const file of files) {
        const density = scale ?? Number(file.name.match(/@([23])x\.png$/i)?.[1] ?? 1);
        const name = filenameFor(base, density);
        if (incoming.has(name)) throw new Error(`${density}× 파일은 한 개만 선택하세요.`);
        const asset = await checkedImage(file, name);
        const [width, height] = logicalSize(asset);
        if (!Number.isInteger(width) || !Number.isInteger(height)) throw new Error(`${density}× 이미지는 가로와 세로가 ${density}의 배수여야 합니다.`);
        incoming.set(name, asset);
      }
      const [width, height] = logicalSize(incoming.values().next().value);
      if ([...incoming.values()].some(asset => {
        const [w, h] = logicalSize(asset);
        return w !== width || h !== height;
      })) throw new Error('선택한 PNG의 1× 기준 크기가 서로 다릅니다.');
      // Retain variants that still match the dimensions of the new asset.
      for (const old of variants) {
        const [w, h] = logicalSize(old);
        if (w === width && h === height) next.set(filenameFor(base, old.scale), old.name === filenameFor(base, old.scale) ? old : { ...old, base });
        else if (base === current) next.delete(old.name);
      }
      for (const [name, asset] of incoming) next.set(name, asset);
      checkAssetBudget(next);
      setAssets(next);
      apply(base);
      if (path?.[0] === 'bubbles') renderSection('images');
      else renderSection('bubbles');
    }, localStatus);
  }
  upload.addEventListener('change', () => {
    add(Array.from(upload.files));
    upload.value = '';
  });
  card.addEventListener('dragover', event => {
    if (!event.dataTransfer.types.includes('Files')) return;
    event.preventDefault();
    event.dataTransfer.dropEffect = 'copy';
    card.classList.add('dropping');
  });
  card.addEventListener('dragleave', event => {
    if (!card.contains(event.relatedTarget)) card.classList.remove('dropping');
  });
  card.addEventListener('drop', event => {
    if (!event.dataTransfer.files.length) return;
    event.preventDefault();
    card.classList.remove('dropping');
    add(Array.from(event.dataTransfer.files));
  });
  const advanced = node('details');
  advanced.dataset.keep = `image:${path?.join('.') ?? label}`;
  advanced.append(node('summary', '배율·기존 이미지'), field(`${label}에 연결`, imageSelect(current, apply)));
  const scales = node('div', undefined, 'slot-actions');
  for (const scale of [1, 2, 3]) {
    const picker = node('input', undefined, 'sr-only');
    picker.type = 'file';
    picker.setAttribute('aria-label', `${label} ${scale}× 이미지`);
    picker.addEventListener('change', () => {
      add(Array.from(picker.files), scale);
      picker.value = '';
    });
    const scaleLabel = node('label', `${scale}× 첨부`, 'maker-button secondary slot-upload');
    scaleLabel.append(picker);
    scales.append(scaleLabel);
  }
  const source = variants.at(-1);
  const missingScales = source ? [1, 2].filter(scale => scale < source.scale && !variants.some(item => item.scale === scale)) : [];
  if (missingScales.length) {
    scales.append(button('낮은 배율 만들기', () => operation('배율별 PNG를 만드는 중…', async () => {
      const [width, height] = logicalSize(source);
      if (!Number.isInteger(width) || !Number.isInteger(height)) throw new Error('원본 크기를 배율로 정확히 나눌 수 없습니다.');
      const next = new Map(assets);
      const bitmap = await createImageBitmap(source.blob);
      try {
        const canvas = document.createElement('canvas');
        const context = canvas.getContext('2d');
        if (!context) throw new Error('이 브라우저에서 이미지 크기를 바꿀 수 없습니다.');
        for (const scale of missingScales) {
          canvas.width = width * scale;
          canvas.height = height * scale;
          context.imageSmoothingQuality = 'high';
          context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
          const blob = await new Promise(resolve => canvas.toBlob(resolve, 'image/png'));
          if (!blob) throw new Error('배율별 PNG를 만들지 못했습니다.');
          const name = filenameFor(current, scale);
          next.set(name, await inspectImage(blob, name));
        }
      } finally {
        bitmap.close();
      }
      checkAssetBudget(next);
      setAssets(next);
      change();
      refresh();
      if (path?.[0] === 'bubbles') renderSection('images');
      else renderSection('bubbles');
    }, localStatus)));
  }
  advanced.append(scales, node('p', '기본 첨부는 파일명의 @2x·@3x를 읽습니다. 크기가 다른 이미지로 교체하면 맞지 않는 배율은 제거됩니다.', 'hint'));
  const actions = node('div', undefined, 'slot-actions');
  actions.append(control);
  if (current) actions.append(button('연결 해제', () => apply(undefined)));
  info.append(actions);
  card.append(thumb, info, advanced, localStatus);
  return card;
}

function imageField(label, path, preferred, size) {
  return imageCard({ label, path, current: read(path), update: value => write(path, value), preferred, size });
}

function renderInfo() {
  return [
    grid([
      field('테마 이름', textInput(theme.name, bind(['name']), { placeholder: '나의 테마', maxLength: 100 })),
      field('테마 ID', textInput(theme.id, bind(['id']), { placeholder: 'my-theme', maxLength: 100 })),
      field('지원하는 화면 모드', select([
        ['', '앱 기본값'], ['both', '밝게·어둡게'], ['light', '밝게만'], ['dark', '어둡게만'],
      ], theme.colorSet, value => bind(['colorSet'])(value || undefined))),
      ...[['glass', '반투명 상단·하단 바'], ['tabText', '하단 탭 이름']].map(([key, label]) =>
        field(label, select([['', '앱 기본값'], ['true', '사용'], ['false', '사용 안 함']], theme[key],
          value => bind([key])(value === '' ? undefined : value === 'true')))),
    ]),
    node('p', '테마 이름은 앱에 표시됩니다. 같은 ID로 다시 가져오면 기존 테마를 교체할 수 있습니다.', 'hint'),
  ];
}

function detailsGroup(label, children, open = false) {
  const details = node('details');
  details.open = open;
  details.dataset.keep = label;
  details.append(node('summary', label), ...children);
  return details;
}

function renderColors() {
  const choose = select([['light', '밝게'], ['dark', '어둡게']], colorMode, value => {
    colorMode = value;
    setPreview({ mode: value });
    renderSection('colors');
  });
  const colors = theme[colorMode] ?? {};
  const defaults = colorMode === 'dark' ? ['#202738', '#E8EDF8', '#96A7FA'] : ['#F2F6FE', '#18293C', '#395CC9'];
  const swatches = [['background', '바탕'], ['ink', '글자'], ['accent', '포인트']].map(([key, label], index) => {
    const color = node('input');
    color.type = 'color';
    color.value = isColor(colors[key]) ? `#${colors[key].slice(-6)}` : defaults[index];
    return [color, field(label, color)];
  });
  const quick = node('div', undefined, 'quick-palette');
  quick.append(...swatches.map(([, control]) => control), button('기본 색 채우기', () => {
    const [background, ink, accent] = swatches.map(([control]) => control.value.toUpperCase());
    const onPrimary = contrastText(accent);
    theme[colorMode] = {
      ...theme[colorMode], background, listBackground: background, chatBackground: background,
      ink, receivedText: ink, primary: accent, accent, onPrimary, sentText: onPrimary,
    };
    change();
    renderSection('colors');
  }));
  return [
    field('편집할 색상 모드', choose),
    quick,
    node('p', '기본 색 채우기는 배경·본문·강조 색을 한 번에 설정합니다. 빈 칸은 앱 기본값을 사용합니다.', 'hint'),
    ...Object.entries(palettes).map(([label, fields], index) => {
      const controls = Object.entries(fields).map(([key, caption]) => colorField(caption, [colorMode, key]));
      if (Object.hasOwn(fields, 'tabBar')) {
        controls.unshift(node('p', '기본 정보에서 반투명 상단·하단 바를 끄면 휴대폰 탭바에 적용됩니다.', 'hint'));
      }
      return detailsGroup(label, controls, index === 0);
    }),
  ];
}

function contrastText(hex) {
  const [r, g, b] = hex.slice(1).match(/../g).map(value => {
    const channel = parseInt(value, 16) / 255;
    return channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b > 0.179 ? '#000000' : '#FFFFFF';
}

function renderAssets() {
  const upload = node('input');
  upload.type = 'file';
  upload.multiple = true;
  upload.addEventListener('change', () => {
    const files = Array.from(upload.files);
    if (!files.length) return;
    operation('이미지를 확인하는 중…', async () => {
      const next = new Map(assets);
      for (const file of files) {
        const image = await checkedImage(file, file.name);
        next.set(file.name, image);
      }
      checkAssetBudget(next);
      setAssets(next);
      change();
      renderSection('images');
      renderSection('bubbles');
      setStatus(`PNG ${files.length}개를 추가했습니다.`);
    });
  });

  const references = assetReferences(theme);
  const list = [...families.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([name, variants]) => {
    const details = node('details');
    details.append(node('summary', `${name} · ${variants.map(image => `${image.scale}×`).join(' / ')}`));
    const thumb = node('img', undefined, 'asset-thumbnail');
    thumb.alt = '';
    thumb.loading = 'lazy';
    thumb.src = resolveImage(name).url;
    details.append(thumb, node('p', references.get(name)?.join(', ') ?? '연결된 항목 없음', 'hint'));
    for (const variant of variants) {
      const row = node('div', undefined, 'variant-row');
      const remove = button(`${variant.scale}× 삭제`, () => {
        const next = new Map(assets);
        next.delete(variant.name);
        setAssets(next);
        change();
        renderSection('images');
        renderSection('bubbles');
        setStatus(`${variant.name}을 삭제했습니다.`);
      });
      remove.disabled = variants.length === 1 && references.has(name);
      row.append(node('span', `${variant.scale}× · ${variant.width} × ${variant.height}px`), remove);
      details.append(row);
    }
    return details;
  });
  return [
    field('PNG 추가 또는 교체', upload),
    node('p', '여러 파일을 함께 선택할 수 있어요. 같은 이름은 교체됩니다. 예: frame.png, frame@2x.png, frame@3x.png', 'hint'),
    ...list,
  ];
}

function cards(items) {
  const container = node('div', undefined, 'slot-grid');
  container.append(...items);
  return container;
}

function renderScreens() {
  const avatars = Array.isArray(theme.defaultAvatars) ? theme.defaultAvatars : [];
  const avatarCards = avatars.map((current, index) => imageCard({
    label: `프로필 ${index + 1}`, size: '56 × 56', preferred: `avatar-${index + 1}`, current,
    path: ['defaultAvatars', index],
    update: value => {
      const next = [...avatars];
      if (value) next[index] = value;
      else next.splice(index, 1);
      write(['defaultAvatars'], next.length ? next : undefined);
    },
  }));
  if (avatars.length < 64) avatarCards.push(imageCard({
    label: '프로필 추가', path: ['defaultAvatars', avatars.length], size: '56 × 56', preferred: `avatar-${avatars.length + 1}`,
    update: value => { if (value) write(['defaultAvatars'], [...avatars, value]); },
  }));

  const pinBulk = node('div', undefined, 'slot-actions');
  for (const [state, label] of Object.entries(states)) {
    const use = select([['', '한 이미지로 지정'], ...[...families.keys()].sort().map(name => [name, name])], '', value => {
      apply.disabled = !value;
    });
    const apply = button('6자리에 적용', () => {
      if (!use.value) return;
      for (const position of positions) write(['lockBullets', position, state], use.value);
      change();
      renderSection('images');
    });
    apply.disabled = true;
    pinBulk.append(field(label, use), apply);
  }
  return [
    node('p', '각 칸에 PNG를 바로 첨부하세요. 비워 둔 항목은 앱 기본값을 사용합니다.', 'hint'),
    node('h3', '배경'),
    cards(Object.entries(backgroundFields).filter(([key]) => key !== 'lockKeyHighlightedImage')
      .map(([key, label]) => imageField(label, [key], imageNames[key], '430 × 932'))),
    node('h3', '하단 탭'),
    ...Object.entries(tabs).map(([key, title]) => fieldset(title, [cards(
      Object.entries(states).map(([state, label]) => imageField(
        `${title} ${label}`, ['tabs', key, state], `tab-${key}-${state}`, '32 × 32',
      )),
    )])),
    node('h3', '기본 프로필'),
    cards(avatarCards),
    node('h3', '잠금 화면'),
    cards([imageField(backgroundFields.lockKeyHighlightedImage, ['lockKeyHighlightedImage'], imageNames.lockKeyHighlightedImage, '80 × 80')]),
    detailsGroup('PIN 이미지', [
      pinBulk,
      ...positions.map((key, index) => fieldset(`${index + 1}번째 자리`, [cards(
        Object.entries(states).map(([state, label]) => imageField(
          `PIN ${index + 1}번 ${label}`, ['lockBullets', key, state], `pin-${index + 1}-${state}`, '36 × 36',
        )),
      )])),
    ]),
    detailsGroup('이미지 보관함', renderAssets()),
  ];
}

function edgeFields(path, key, defaults, refresh) {
  const current = read([...path, key]);
  const controls = edges.map((label, index) => {
    const input = textInput(current?.[index], value => {
      const previous = read([...path, key]);
      const next = Array.isArray(previous) && previous.length === 4 ? [...previous] : [...defaults];
      next[index] = value ?? 0;
      bind([...path, key])(next);
      refresh();
    }, { numeric: true, placeholder: String(defaults[index]) });
    return input;
  });
  return { view: grid(controls.map((input, index) => field(edges[index], input))), controls };
}

function bubbleGeometry(path, asset) {
  const box = node('div', undefined, 'bubble-geometry');
  const image = node('img', undefined, 'bubble-grid-image');
  const area = node('div', undefined, 'bubble-grid-area');
  const padding = node('div', undefined, 'bubble-grid-padding');
  let refresh = () => {};
  const stretch = edgeFields(path, 'stretch', [0, 0, 0, 0], () => refresh());
  const insets = edgeFields(path, 'padding', [0, 0, 0, 0], () => refresh());
  if (asset) {
    const logical = logicalSize(asset);
    const [width, height] = logical.map(size => Math.max(1, Math.floor(size)));
    const stage = node('div', undefined, 'bubble-grid-stage');
    image.src = asset.url;
    image.alt = '말풍선 원본';
    stage.style.aspectRatio = `${width} / ${height}`;
    stage.append(image, area, padding);
    const setBox = (element, values) => {
      const safe = edges.map((_, index) => Math.max(0, Number(values?.[index]) || 0));
      element.style.inset = safe.map((value, index) =>
        `${Math.min(100, value / (index % 2 ? width : height) * 100)}%`).join(' ');
    };
    refresh = () => {
      setBox(area, read([...path, 'stretch']));
      setBox(padding, read([...path, 'padding']));
    };
    function move(event) {
      const rect = stage.getBoundingClientRect();
      const current = read([...path, 'stretch']) ?? [0, 0, 0, 0];
      const innerWidth = Math.max(1, Math.round(width - Number(current[1] || 0) - Number(current[3] || 0)));
      const innerHeight = Math.max(1, Math.round(height - Number(current[0] || 0) - Number(current[2] || 0)));
      const left = Math.max(0, Math.min(width - innerWidth, Math.floor((event.clientX - rect.left) / rect.width * width - innerWidth / 2)));
      const top = Math.max(0, Math.min(height - innerHeight, Math.floor((event.clientY - rect.top) / rect.height * height - innerHeight / 2)));
      const values = [top, Math.floor(width - left - innerWidth), Math.floor(height - top - innerHeight), left];
      bind([...path, 'stretch'])(values);
      stretch.controls.forEach((input, index) => { input.value = values[index]; });
      refresh();
    }
    stage.addEventListener('pointerdown', event => {
      if (!event.isPrimary || event.button !== 0) return;
      stage.setPointerCapture(event.pointerId);
      move(event);
    });
    stage.addEventListener('pointermove', event => {
      if (stage.hasPointerCapture(event.pointerId)) move(event);
    });
    box.append(stage, node('p', '실선은 늘어나는 영역, 점선은 글자 영역입니다. 이미지 위에서 실선 영역을 옮길 수 있습니다.', 'hint'));
    refresh();
  }
  box.append(
    fieldset('늘리지 않는 가장자리 (pt)', [stretch.view]),
    fieldset('글자 여백 (pt)', [insets.view]),
  );
  return box;
}

function bubbleDetails(direction, group, state) {
  const path = ['bubbles', direction, group, state];
  const bubble = read(path);
  const mode = bubble ? Object.hasOwn(bubble, 'image') ? 'image' : 'shape' : '';
  const title = `${directions[direction]} · ${groups[group]} · ${states[state]}`;
  const content = [
    imageCard({
      label: title, current: bubble?.image,
      preferred: `bubble-${direction}-${group}-${state}`,
      refresh: () => renderSection('bubbles'),
      update: value => {
        if (!value) {
          write(path, undefined);
          return;
        }
        const variant = families.get(value)?.[0];
        if (!variant) return;
        const [width, height] = logicalSize(variant);
        const vertical = Math.floor(height / 4);
        const horizontal = Math.floor(width / 4);
        write(path, { image: value, stretch: [vertical, horizontal, vertical, horizontal], padding: [vertical, horizontal, vertical, horizontal], ...(
          bubble?.image === value ? bubble : {}
        ) });
      },
    }),
    field('말풍선 방식', select([['', '앱 기본값'], ['shape', '색과 테두리'], ['image', 'PNG 이미지']], mode, value => {
      bind(path)(value === 'shape' ? { radius: 16 } : value === 'image' ? { image: '', stretch: [0, 0, 0, 0] } : undefined);
      renderSection('bubbles');
    })),
  ];
  if (mode === 'shape') content.push(grid([
    field('모서리 반경 (pt)', textInput(bubble.radius, bind([...path, 'radius']), { numeric: true })),
    field('테두리 두께 (pt)', textInput(bubble.borderWidth, bind([...path, 'borderWidth']), { numeric: true })),
    colorField('채우기 색', [...path, 'fill']),
    colorField('테두리 색', [...path, 'border']),
  ]));
  if (mode === 'image') content.push(bubbleGeometry(path, resolveImage(bubble.image)));
  return markField(detailsGroup(title, content, state === 'normal'), path, title);
}

function renderBubbles() {
  return [
    node('p', 'PNG를 첨부하면 늘어나는 영역과 글자 여백이 기본으로 설정됩니다. 이미지 없이 색과 테두리만 정할 수도 있습니다.', 'hint'),
    ...Object.keys(directions).map(direction => fieldset(directions[direction],
      Object.keys(groups).flatMap(group => Object.keys(states).map(state => bubbleDetails(direction, group, state))))),
  ];
}

const panels = {
  info: ['기본 정보', renderInfo],
  images: ['이미지', renderScreens],
  bubbles: ['말풍선', renderBubbles],
  colors: ['색상', renderColors],
};

function renderSection(key, preserve = true) {
  const section = editorSections.get(key);
  const open = preserve
    ? new Map([...section.querySelectorAll('details[data-keep]')].map(item => [item.dataset.keep, item.open]))
    : new Map();
  const [title, render] = panels[key];
  section.replaceChildren(node('h2', title), ...render());
  for (const item of section.querySelectorAll('details[data-keep]')) {
    if (open.has(item.dataset.keep)) item.open = open.get(item.dataset.keep);
  }
}

function showPreviewLinks(keys) {
  previewKeys.replaceChildren();
  for (const key of new Set(keys)) {
    const fullKey = Object.values(palettes).some(fields => Object.hasOwn(fields, key)) ? `${preview.mode}.${key}` : key;
    const targetKey = key === 'defaultAvatars' ? 'defaultAvatars.0' : fullKey;
    const currentKey = fullKey !== key ? `${colorMode}.${key}` : targetKey;
    const find = value => [...editor.querySelectorAll('[data-field]')].find(item => item.dataset.field === value);
    const initial = find(currentKey);
    if (!initial) continue;
    previewKeys.append(button(initial.dataset.caption, () => {
      if (targetKey !== currentKey) {
        colorMode = preview.mode;
        renderSection('colors');
      }
      const target = find(targetKey);
      if (!target) return;
      for (let parent = target; parent && parent !== editor; parent = parent.parentElement) {
        if (parent.tagName === 'DETAILS') parent.open = true;
      }
      target.focus({ preventScroll: true });
      target.scrollIntoView({ block: 'center' });
    }));
  }
  previewHint.hidden = previewKeys.childElementCount > 0;
}

function setAssets(next) {
  for (const [name, cached] of imageUrls) {
    if (next.get(name)?.blob === cached.blob) continue;
    URL.revokeObjectURL(cached.url);
    imageUrls.delete(name);
  }
  assets = next;
  families = assetGroups(assets);
}

function resolveImage(name) {
  const variant = families.get(name)?.at(-1);
  if (!variant) return null;
  if (!imageUrls.has(variant.name)) {
    imageUrls.set(variant.name, { blob: variant.blob, url: URL.createObjectURL(variant.blob) });
  }
  return { ...variant, url: imageUrls.get(variant.name).url };
}

function setPreview(changes) {
  preview = { ...preview, ...changes };
  for (const [key, group] of Object.entries(previewChoices)) {
    for (const input of group.querySelectorAll('input')) input.checked = input.value === preview[key];
  }
  selectedToggle.checked = preview.selected;
  previewSelection.hidden = !['room', 'pc'].includes(preview.screen);
  previewFrame.dataset.screen = preview.screen;
  previewKeys.replaceChildren();
  previewHint.hidden = false;
  queuePreview();
}

function queuePreview() {
  if (previewPending) return;
  previewPending = true;
  requestAnimationFrame(() => {
    previewPending = false;
    const settings = { theme, ...preview };
    if (sentFamilies !== families) {
      settings.images = families;
      sentFamilies = families;
    }
    paintPreview(settings);
  });
}

function setStatus(message, error = false) {
  status.textContent = message;
  status.classList.toggle('error', error);
}

async function operation(message, action, area = status) {
  area.textContent = message;
  area.classList.remove('error');
  editor.inert = true;
  openInput.disabled = saveButton.disabled = exportButton.disabled = true;
  try {
    await action();
    if (area.textContent === message) area.textContent = '';
  } catch (error) {
    area.textContent = error.message;
    area.classList.add('error');
  } finally {
    editor.inert = false;
    openInput.disabled = saveButton.disabled = exportButton.disabled = false;
  }
}

function showDownload(link, archive, extension) {
  clearDownload(link);
  const stem = (typeof theme.id === 'string' ? theme.id : '').trim().replace(/[^a-z0-9_-]+/gi, '-').slice(0, 80) || 'bewith-theme';
  link.href = URL.createObjectURL(archive);
  link.download = `${stem}${extension}`;
  link.hidden = false;
  link.click();
}

function showChecks({ errors, warnings }) {
  checkList.replaceChildren();
  checkSummary.textContent = errors.length
    ? `수정할 항목 ${errors.length}개 · 경고 ${warnings.length}개`
    : `형식 검사 통과 · PNG ${assets.size}개 · 경고 ${warnings.length}개`;
  for (const [level, messages] of [['error', errors], ['warning', warnings]]) {
    for (const message of messages) {
      const item = node('li', `${level === 'error' ? '오류' : '경고'} · ${message}`);
      item.dataset.level = level;
      checkList.append(item);
    }
  }
}

function queueChecks() {
  if (checkPending) return;
  checkPending = true;
  requestAnimationFrame(() => {
    checkPending = false;
    showChecks(validateTheme(theme, assets));
  });
}

function setImportReport(report, filename) {
  clearDownload(importReportLink);
  importWarnings.replaceChildren();
  importReport.hidden = !report;
  importReport.open = Boolean(report?.warnings.length);
  if (!report) return;

  const count = report.warnings.length;
  importSummary.textContent = count ? `변환 보고서 · 경고 ${count}건` : '변환 보고서 · 경고 없음';
  importWarnings.hidden = count === 0;
  for (const warning of report.warnings) importWarnings.append(node('li', warning));
  const file = new Blob([JSON.stringify(report, null, 2) + '\n'], { type: 'application/json' });
  importReportLink.href = URL.createObjectURL(file);
  importReportLink.download = `${filename.replace(/\.ktheme$/i, '')}-report.json`;
  importReportLink.hidden = false;
}

function loadEditor(opened) {
  theme = opened.theme;
  setAssets(opened.assets);
  change();
  const restored = opened.preview;
  const legacyScreens = new Map([['chat', 'room'], ['list', 'friends'], ['settings', 'more']]);
  const screen = legacyScreens.get(restored?.screen) ?? restored?.screen;
  setPreview({
    screen: previewScreens.includes(screen) ? screen : 'room',
    mode: restored?.mode === 'dark' ? 'dark' : 'light',
    selected: restored?.selected === true,
  });
  colorMode = preview.mode;
  for (const key of editorSections.keys()) renderSection(key, false);
}

openInput.addEventListener('change', () => {
  const file = openInput.files[0];
  openInput.value = '';
  if (!file) return;
  if (!/\.(ktheme|bwctheme|zip)$/i.test(file.name)) {
    setStatus('*.ktheme, .bwctheme 또는 작업 ZIP 파일을 선택하세요.', true);
    return;
  }
  const isKtheme = /\.ktheme$/i.test(file.name);
  operation(isKtheme ? '테마를 변환하는 중…' : '파일을 여는 중…', async () => {
    if (isKtheme) {
      const converted = await convertLocally(file, { editable: true });
      loadEditor(await fromConversion(converted));
      setImportReport(converted.report, file.name);
      setStatus(`${file.name}을 변환해 편집 프로젝트로 열었습니다.`);
    } else {
      loadEditor(await openProject(file));
      setImportReport(undefined);
      setStatus(`${file.name}을 열었습니다.`);
    }
  });
});

saveButton.addEventListener('click', () => operation('작업 ZIP을 만드는 중…', async () => {
  showDownload(download, await saveProject(theme, assets, preview), '.bwcproject.zip');
  setStatus('작업 ZIP을 준비했습니다.');
}));

exportButton.addEventListener('click', () => operation('테마를 검사하는 중…', async () => {
  clearDownload(themeDownload);
  const results = validateTheme(theme, assets);
  showChecks(results);
  if (results.errors.length) throw new Error('위 목록의 오류를 먼저 수정해 주세요.');
  try {
    showDownload(themeDownload, await exportTheme(theme, assets), '.bwctheme');
    exportStatus.textContent = '테마 파일을 준비했습니다.';
  } catch (error) {
    showChecks({ ...results, errors: [error.message] });
    throw error;
  }
}, exportStatus));

expandButton.addEventListener('click', () => {
  const expanded = previewFrame.closest('.maker-grid').classList.toggle('preview-wide');
  expandButton.setAttribute('aria-pressed', String(expanded));
  expandButton.textContent = expanded ? '기본 보기' : '크게 보기';
});

for (const [key, group] of Object.entries(previewChoices)) {
  group.addEventListener('change', event => setPreview({ [key]: event.target.value }));
}
selectedToggle.addEventListener('change', () => setPreview({ selected: selectedToggle.checked }));

for (const [key, [label]] of [...Object.entries(panels), ['export', ['내보내기']]]) {
  const link = node('a', label);
  link.href = `#edit-${key}`;
  nav.append(link);
  if (key === 'export') continue;
  const section = node('section', undefined, 'maker-card edit-section');
  section.id = `edit-${key}`;
  editorSections.set(key, section);
  editor.append(section);
  renderSection(key);
}
setPreview(preview);
queueChecks();
