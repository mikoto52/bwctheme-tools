import { convert } from './converter.mjs';

export async function convertLocally(file, options) {
  if (globalThis.origin === 'null' || typeof Worker === 'undefined') return convert(file, options);

  let worker;
  try {
    worker = new Worker('./worker.js');
  } catch {
    return convert(file, options);
  }

  let message;
  try {
    message = await new Promise((resolve, reject) => {
      worker.onmessage = ({ data }) => resolve(data);
      worker.onerror = reject;
      worker.onmessageerror = reject;
      worker.postMessage({ file, options });
    });
  } catch {
    return convert(file, options);
  } finally {
    worker.terminate();
  }
  if (message.error) throw new Error(message.error);
  return message;
}
