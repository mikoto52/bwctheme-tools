import { convert } from './converter.mjs';

self.onmessage = async ({ data: { file, options } }) => {
  try {
    self.postMessage(await convert(file, options));
  } catch (error) {
    self.postMessage({ error: error.message });
  }
};
