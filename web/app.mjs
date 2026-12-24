import { maxUpload } from './converter.mjs';
import { convertLocally } from './conversion-client.mjs';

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

input.addEventListener('change', clearResult);
button.addEventListener('click', async () => {
  clearResult();
  const file = input.files[0];
  if (!file) {
    showError('가져올 테마를 선택하세요.');
    return;
  }
  if (!/\.ktheme$/i.test(file.name)) {
    showError('지원하지 않는 테마 파일입니다.');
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
