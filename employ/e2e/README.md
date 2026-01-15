Run Playwright tests with:

npx playwright test --config=e2e/playwright.config.js

Or use the npm script:

npm run test:e2e

These tests are intentionally kept in `e2e/` to avoid running them via Jest.