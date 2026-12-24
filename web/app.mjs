import { convert, maxUpload } from './converter.mjs';

const form = document.querySelector('#converter');
const input = document.querySelector('#theme');
const button = form.querySelector('button');
const status = document.querySelector('#status');
const result = document.querySelector('#result');
const download = document.querySelector('#download');
const reportLink = document.querySelector('#report');
const panel = document.querySelector('#warning-panel');
const warnings = document.querySelector('#warnings');

function clearResult() {
  for (const link of [download, reportLink]) {
    if (link.hasAttribute('href')) URL.revokeObjectURL(link.href);
    link.removeAttribute('href');
  }
  result.hidden = true;
  panel.open = false;
  panel.hidden = true;
  warnings.replaceChildren();
  status.classList.remove('error');
  status.textContent = '';
}

function showError(message) {
  status.classList.add('error');
  status.textContent = `변환 실패 · ${message}`;
}

async function convertLocally(file) {
  if (globalThis.origin === 'null' || typeof Worker === 'undefined') return convert(file);

  let worker;
  try {
    worker = new Worker('./worker.js');
  } catch {
    return convert(file);
  }

  let message;
  try {
    message = await new Promise((resolve, reject) => {
      worker.onmessage = ({ data }) => resolve(data);
      worker.onerror = reject;
      worker.onmessageerror = reject;
      worker.postMessage(file);
    });
  } catch {
    return convert(file);
  } finally {
    worker.terminate();
  }
  if (message.error) throw new Error(message.error);
  return message;
}

input.addEventListener('change', clearResult);
button.addEventListener('click', async () => {
  clearResult();
  const file = input.files[0];
  if (!file || !/\.ktheme$/i.test(file.name)) {
    showError('.ktheme 파일을 선택하세요.');
    return;
  }
  if (file.size > maxUpload) {
    showError('파일은 32 MiB 이하여야 합니다.');
    return;
  }
  input.disabled = button.disabled = true;
  status.textContent = '테마를 변환하는 중입니다…';
  try {
    const { archive, report } = await convertLocally(file);
    const basename = file.name.slice(0, -'.ktheme'.length);
    download.href = URL.createObjectURL(archive);
    download.download = `${basename}.bwctheme`;
    reportLink.href = URL.createObjectURL(new Blob([JSON.stringify(report, null, 2) + '\n'], { type: 'application/json' }));
    reportLink.download = `${basename}-report.json`;
    for (const warning of report.warnings) {
      const item = document.createElement('li');
      item.textContent = warning;
      warnings.append(item);
    }
    panel.hidden = report.warnings.length === 0;
    panel.open = !panel.hidden;
    document.querySelector('#warning-count').textContent = `변환 경고 ${report.warnings.length}건`;
    result.hidden = false;
    status.textContent = '변환이 완료되었습니다.';
  } catch (error) {
    clearResult();
    showError(error.message);
  } finally {
    input.disabled = button.disabled = false;
  }
});
