import { test, expect } from '@playwright/test';
import type { Page } from '@playwright/test';
import { mkdir } from 'node:fs/promises';
const dir = process.env.BILLING_SCREENSHOT_DIR;
const prefix = process.env.AUTH_SHOT_PREFIX ?? 'auth';
const sizes = [
  { name: '1440x900', width: 1440, height: 900, fits: true },
  { name: '1280x800', width: 1280, height: 800, fits: true },
  { name: '1280x600', width: 1280, height: 600, fits: false },
];
async function shot(page: Page, name: string) {
  if (!dir) return;
  await mkdir(dir, { recursive: true });
  await page.evaluate(() => document.fonts.ready);
  await page.screenshot({ path: `${dir}/${name}.png`, animations: 'disabled' });
}
for (const size of sizes) {
  test(`auth screens fit ${size.name}`, async ({ page }) => {
    await page.setViewportSize({ width: size.width, height: size.height });
    await page.goto('/login');
    await expect(
      page.getByRole('heading', { name: 'Welcome back' }),
    ).toBeVisible();
    const login = await page.evaluate(() => ({
      scroll: document.documentElement.scrollHeight,
      view: window.innerHeight,
    }));
    await shot(page, `${prefix}-login-${size.name}`);
    await page.goto('/signup');
    await expect(
      page.getByRole('heading', { name: 'Create your company account' }),
    ).toBeVisible();
    const signup = await page.evaluate(() => ({
      scroll: document.documentElement.scrollHeight,
      view: window.innerHeight,
    }));
    await shot(page, `${prefix}-signup-${size.name}`);
    const fit = process.env.AUTH_EXPECT_FIT === '1';
    console.log(
      `${size.name} login ${login.scroll}/${login.view} signup ${signup.scroll}/${signup.view}`,
    );
    if (fit && size.fits) {
      expect(login.scroll, 'login page height').toBeLessThanOrEqual(
        login.view + 1,
      );
      expect(signup.scroll, 'signup page height').toBeLessThanOrEqual(
        signup.view + 1,
      );
    }
    if (fit && !size.fits) {
      // Short window: the page may scroll, but the form must stay reachable.
      await page.getByLabel('Work email').fill('probe@example.com');
      await expect(page.getByLabel('Work email')).toBeVisible();
    }
  });
}
