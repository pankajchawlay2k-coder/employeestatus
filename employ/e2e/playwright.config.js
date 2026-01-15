const { defineConfig } = require('@playwright/test');

const path = require('path');

module.exports = defineConfig({
  timeout: 30_000,
  use: {
    headless: true,
    viewport: { width: 1280, height: 720 },
    baseURL: 'http://127.0.0.1:4000'
  },
  webServer: {
    command: 'node server.js',
    cwd: path.resolve(__dirname, '..'),
    port: 4001,
    timeout: 20000,
    reuseExistingServer: true
  },
  projects: [
    { name: 'chromium', use: { browserName: 'chromium' } }
  ]
});