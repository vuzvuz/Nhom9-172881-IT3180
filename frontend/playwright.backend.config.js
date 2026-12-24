import base from './playwright.config.js';
export default {
  ...base,
  testMatch: '**/backend.spec.js',
  use: { ...base.use, baseURL: 'http://127.0.0.1:5177' },
  webServer: {
    ...base.webServer,
    env: { VITE_USE_MOCK: 'false' },
    command: 'npm run dev -- --host 127.0.0.1 --port 5177 --strictPort',
    url: 'http://127.0.0.1:5177',
  },
};
