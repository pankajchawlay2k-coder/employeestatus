const { test, expect } = require('@playwright/test');

test('admin analytics view button opens popup window with employee data', async ({ page, context }) => {
  // Set up authentication by setting localStorage token
  await page.goto('/admin.html');
  await page.evaluate(() => {
    localStorage.setItem('token', 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpZCI6IjY5NjhmNGIwZTdjNDZiY2I2MTMzYzY3YyIsInJvbGUiOiJhZG1pbiIsImlhdCI6MTc2ODQ4NjA2NCwiZXhwIjoxNzY5MDkwODY0fQ.JmlAZEPlLC5PzBgq95CQBu77x7J00Cey2eyEY40LzVk');
  });

  // Reload page with token
  await page.reload();
  await page.waitForLoadState('networkidle');

  // Click on Analytics in sidebar
  await page.click('a:has-text("Analytics")');
  await page.waitForTimeout(2000); // Wait for section to load

  // Check if employees grid is populated
  const grid = page.locator('#employees-grid');
  await expect(grid).toBeVisible();

  // Check if there are employee cards
  const employeeCards = page.locator('.employee-card');
  const cardCount = await employeeCards.count();
  expect(cardCount).toBeGreaterThan(0);

  // Click the View button on the first employee card
  const firstViewButton = employeeCards.first().locator('button:has-text("View")');
  await expect(firstViewButton).toBeVisible();

  // Handle popup window
  const [popup] = await Promise.all([
    context.waitForEvent('page'),
    firstViewButton.click()
  ]);

  // Wait for popup to load
  await popup.waitForLoadState('networkidle');

  // Check if popup has correct title
  await expect(popup).toHaveTitle(/Employee Details/);

  // Check if popup contains employee data
  const employeeName = popup.locator('.detail-value').first();
  await expect(employeeName).not.toHaveText('-');

  // Check if stats are populated
  const statValues = popup.locator('.stat-value');
  await expect(statValues.first()).toBeVisible();

  // Check if chart container exists
  const chartContainer = popup.locator('.chart-container');
  await expect(chartContainer).toBeVisible();

  // Close popup
  await popup.close();

  // Test table view button (if exists)
  const tableViewButtons = page.locator('#analytics-employees-table tbody tr button:has-text("View")');
  if (await tableViewButtons.count() > 0) {
    const [popup2] = await Promise.all([
      context.waitForEvent('page'),
      tableViewButtons.first().click()
    ]);

    await popup2.waitForLoadState('networkidle');
    await expect(popup2).toHaveTitle(/Employee Details/);
    await popup2.close();
  }
});
