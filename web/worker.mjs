import { convert } from './converter.mjs';

self.onmessage = async ({ data: file }) => {
  try {
    self.postMessage(await convert(file));
  } catch (error) {
    self.postMessage({ error: error.message });
  }
};
