import { test, expect, devices } from '@playwright/test';
import type { Page } from '@playwright/test';
import { mkdir, readFile } from 'node:fs/promises';
const preview = process.env.BILLING_SCREENSHOT_DIR;
async function shot(page: Page, name: string) {
  if (preview) {
    await mkdir(preview, { recursive: true });
    await page.evaluate(() => document.fonts.ready);
    await page.screenshot({
      path: `${preview}/${name}.png`,
      fullPage: !name.includes('-phone'),
      animations: 'disabled',
    });
  }
}
async function signIn(page: Page) {
  await page.goto('/login');
  await page.getByLabel('Email', { exact: true }).fill('sara@acme.example');
  await page.getByLabel('Password', { exact: true }).fill('LocalDemo482!');
  await page.getByRole('button', { name: 'Log in' }).click();
  await expect(
    page.getByRole('heading', { name: 'Plan features' }),
  ).toBeVisible();
}
test('signup, pricing, simulated cancellation, checkout activation, and real invoice projection', async ({
  page,
}) => {
  const suffix = Date.now();
  await page.goto('/login');
  await expect(
    page.getByRole('heading', { name: 'Welcome back' }),
  ).toBeVisible();
  await shot(page, '01-login-desktop');
  const phone = await page
    .context()
    .browser()!
    .newContext({ ...devices['iPhone 13'] });
  const mobile = await phone.newPage();
  await mobile.goto('/login');
  await expect(
    mobile.getByRole('heading', { name: 'Welcome back' }),
  ).toBeVisible();
  await shot(mobile, '01-login-phone');
  await page.getByRole('link', { name: 'Create an account' }).click();
  await expect(
    page.getByRole('heading', { name: 'Create your company account' }),
  ).toBeVisible();
  await shot(page, '02-signup-desktop');
  await mobile.goto('/signup');
  await expect(
    mobile.getByRole('heading', { name: 'Create your company account' }),
  ).toBeVisible();
  await shot(mobile, '02-signup-phone');
  await phone.close();
  await page.getByLabel('Company name', { exact: false }).fill('Northstar Lab');
  await page.getByLabel('Your full name').fill('Demo Account');
  await page.getByLabel('Work email').fill(`owner-${suffix}@northstar.example`);
  await page.getByLabel('Password', { exact: true }).fill('LocalDemo482!');
  await page.getByRole('checkbox').check();
  await page.getByRole('button', { name: 'Create account' }).click();
  await expect(
    page.getByRole('heading', {
      name: /Welcome to Billing Console, Northstar Lab/,
    }),
  ).toBeVisible();
  await shot(page, '03-plans-desktop');
  const sameSessionPhone = await page
    .context()
    .browser()!
    .newContext({
      ...devices['iPhone 13'],
      storageState: await page.context().storageState(),
    });
  const mp = await sameSessionPhone.newPage();
  await mp.goto('/plans');
  await expect(
    mp.getByRole('heading', { name: 'Pro', exact: true }),
  ).toBeVisible();
  await shot(mp, '03-plans-phone');
  await page.getByRole('button', { name: 'Annual billing' }).click();
  await expect(
    page.getByRole('heading', { name: 'Pro Annual', exact: true }),
  ).toBeVisible();
  await page.getByRole('button', { name: 'Monthly billing' }).click();
  await page
    .getByRole('button', { name: 'Continue to checkout' })
    .nth(1)
    .click();
  await expect(
    page.getByRole('heading', { name: 'Simulated Stripe Checkout' }),
  ).toBeVisible();
  await page.getByRole('link', { name: 'Cancel checkout' }).click();
  await expect(
    page.getByRole('heading', { name: 'Checkout canceled' }),
  ).toBeVisible();
  await shot(page, '04-checkout-cancel-desktop');
  await mp.goto('/billing/cancel');
  await expect(
    mp.getByRole('heading', { name: 'Checkout canceled' }),
  ).toBeVisible();
  await shot(mp, '04-checkout-cancel-phone');
  await page.getByRole('button', { name: 'Back to plans' }).click();
  await page
    .getByRole('button', { name: 'Continue to checkout' })
    .nth(1)
    .click();
  await expect(
    page.getByRole('heading', { name: 'Simulated Stripe Checkout' }),
  ).toBeVisible();
  await page
    .getByRole('button', { name: 'Complete simulated payment' })
    .click();
  await expect(
    page.getByRole('heading', { name: /You’re on the Pro plan/ }),
  ).toBeVisible();
  await shot(page, '05-checkout-success-desktop');
  await mp.goto(page.url());
  await expect(
    mp.getByRole('heading', { name: /You’re on the Pro plan/ }),
  ).toBeVisible();
  await shot(mp, '05-checkout-success-phone');
  await sameSessionPhone.close();
  await page.getByRole('link', { name: 'View billing' }).click();
  await expect(
    page.getByRole('heading', { name: 'Invoices', exact: true }),
  ).toBeVisible();
  await expect(page.getByText('PAID', { exact: true }).last()).toBeVisible();
  await page.locator('tbody button').first().click();
  await expect(
    page.getByRole('heading', { name: 'Linked payments' }),
  ).toBeVisible();
  await expect(
    page
      .getByRole('region', { name: 'linked payment columns' })
      .getByText('SUCCEEDED', { exact: true }),
  ).toBeVisible();
  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Download PDF' }).click();
  const pdf = await download;
  expect(pdf.suggestedFilename()).toBe('simulated-invoice.pdf');
  expect((await readFile((await pdf.path())!)).subarray(0, 8).toString()).toBe(
    '%PDF-1.4',
  );
  expect(
    (await page.context().cookies()).some(
      (cookie) => cookie.name === 'billing_session' && cookie.httpOnly,
    ),
  ).toBe(true);
  expect(await page.evaluate(() => localStorage.length)).toBe(0);
});
test('seeded workspace dashboard, subscription changes, invoice filters and mobile layout', async ({
  page,
  browser,
}) => {
  await signIn(page);
  await shot(page, '06-overview-desktop');
  const phone = await browser.newContext({
    ...devices['iPhone 13'],
    storageState: await page.context().storageState(),
  });
  const mobile = await phone.newPage();
  await mobile.goto('/overview');
  await expect(
    mobile.getByRole('heading', { name: 'Plan features' }),
  ).toBeVisible();
  await shot(mobile, '06-overview-phone');
  await page
    .getByRole('link', { name: 'Subscription', exact: false })
    .first()
    .click();
  await expect(
    page.getByRole('heading', { name: 'Subscription & Plan' }),
  ).toBeVisible();
  await shot(page, '07-subscription-desktop');
  await mobile.goto('/subscription');
  await expect(
    mobile.getByRole('heading', { name: 'Subscription & Plan' }),
  ).toBeVisible();
  await shot(mobile, '07-subscription-phone');
  await page.getByRole('button', { name: /Cancel subscription/ }).click();
  await expect(page.getByRole('dialog')).toBeVisible();
  await shot(page, '07b-subscription-cancel-dialog-desktop');
  await page.getByRole('button', { name: 'Keep subscription' }).click();
  if (
    !(await page
      .getByRole('button', { name: /Resume subscription/ })
      .isVisible())
  ) {
    await page.getByRole('button', { name: /Cancel subscription/ }).click();
    await page
      .getByRole('dialog')
      .getByRole('button', { name: 'Cancel subscription' })
      .click();
    await expect(page.getByText('Cancellation scheduled.')).toBeVisible();
  }
  await page.getByRole('button', { name: /Resume subscription/ }).click();
  await expect(page.getByText('Cancellation removed.')).toBeVisible();
  await page
    .getByRole('button', { name: 'Upgrade to Business', exact: true })
    .click();
  await expect(
    page.getByRole('dialog', { name: 'Change to Business?' }),
  ).toBeVisible();
  await page.getByRole('button', { name: 'Confirm change' }).click();
  await expect
    .poll(
      async () =>
        (
          await (
            await page.request.get('/console-api/subscriptions/current')
          ).json()
        ).plan.name,
    )
    .toBe('Business');
  await page
    .getByRole('button', { name: 'Downgrade to Pro', exact: true })
    .click();
  await expect(
    page.getByRole('dialog', { name: 'Change to Pro?' }),
  ).toBeVisible();
  await page.getByRole('button', { name: 'Confirm change' }).click();
  await expect
    .poll(
      async () =>
        (
          await (
            await page.request.get('/console-api/subscriptions/current')
          ).json()
        ).plan.name,
    )
    .toBe('Pro');
  await page.getByRole('button', { name: 'Open billing portal' }).click();
  await expect(
    page.getByRole('heading', { name: 'Simulated billing portal' }),
  ).toBeVisible();
  await page.goto('/invoices');
  await expect(page.getByText('ACME-0012', { exact: true })).toBeVisible();
  await shot(page, '08-invoices-desktop');
  await mobile.goto('/invoices');
  await expect(mobile.getByText('ACME-0012', { exact: true })).toBeVisible();
  const filtersRight = mobile.getByRole('button', {
    name: 'Scroll invoice status filters right',
  });
  const filtersLeft = mobile.getByRole('button', {
    name: 'Scroll invoice status filters left',
  });
  await expect(filtersRight).toBeVisible();
  await expect(filtersLeft).not.toBeVisible();
  await shot(mobile, '08-invoices-phone');
  const filterGeometry = await mobile
    .locator('#invoice-tabs')
    .evaluate((el) => ({
      scrolls: el.scrollWidth > el.clientWidth,
      oneRow:
        new Set(
          Array.from(
            el.querySelectorAll('button'),
            (b) => b.getBoundingClientRect().top,
          ),
        ).size === 1,
    }));
  expect(filterGeometry).toEqual({ scrolls: true, oneRow: true });
  await filtersRight.click();
  await expect(filtersRight).not.toBeVisible();
  await expect(filtersLeft).toBeVisible();
  const lastFilterVisible = await mobile
    .locator('#invoice-tabs')
    .evaluate((el) => {
      const area = el.getBoundingClientRect();
      const item = el
        .querySelector('button:last-child')!
        .getBoundingClientRect();
      return item.left >= area.left - 1 && item.right <= area.right + 1;
    });
  expect(lastFilterVisible).toBe(true);
  await shot(mobile, '08b-invoices-filters-end-phone');
  await filtersLeft.click();
  await expect(filtersLeft).not.toBeVisible();
  await expect(filtersRight).toBeVisible();
  await mobile.getByRole('link', { name: 'ACME-0012' }).click();
  await expect(
    mobile.getByRole('heading', { name: 'ACME-0012' }),
  ).toBeVisible();
  for (const label of ['Download PDF', 'Pay invoice']) {
    const lines = await mobile
      .getByRole('button', { name: label })
      .getByText(label, { exact: true })
      .evaluate((el) => {
        const range = document.createRange();
        range.selectNodeContents(el);
        return range.getClientRects().length;
      });
    expect(lines).toBe(1);
  }
  await shot(mobile, '09b-invoice-detail-open-phone');

  expect(
    await mobile.evaluate(() => document.documentElement.scrollWidth),
  ).toBeLessThanOrEqual(390);
  await page.getByRole('button', { name: 'Load more invoices' }).click();
  await expect(page.getByText('ACME-0004', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Paid', exact: true }).click();
  await expect(page.getByText('ACME-0011', { exact: true })).toBeVisible();
  await expect(page.getByText('ACME-0012', { exact: true })).toHaveCount(0);
  await page.getByLabel('Search loaded invoices').fill('0011');
  await expect(page.locator('tbody tr')).toHaveCount(1);
  await page.locator('tbody button').first().click();
  await expect(page.getByRole('heading', { name: 'ACME-0011' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Pay invoice' })).toHaveCount(
    0,
  );
  await expect(
    page.getByText('LOCAL SIMULATION', { exact: true }),
  ).not.toBeVisible();
  const rightEdges = await page.evaluate(() =>
    Array.from(
      document.querySelectorAll(
        '[data-amount-column-header],[data-amount-column-value]',
      ),
      (el) => el.getBoundingClientRect().right,
    ),
  );
  expect(rightEdges.length).toBeGreaterThan(1);
  expect(Math.max(...rightEdges) - Math.min(...rightEdges)).toBeLessThan(1);
  await shot(page, '09-invoice-detail-desktop');
  await mobile.goto(page.url());
  await expect(
    mobile.getByRole('heading', { name: 'ACME-0011' }),
  ).toBeVisible();
  await shot(mobile, '09-invoice-detail-phone');
  const dockGeometry = await mobile
    .locator('.workspace-content')
    .evaluate((el) => {
      el.scrollTop = el.scrollHeight;
      const last = el.querySelector(
        '[data-invoice-cards="Linked payment records"]',
      );
      return {
        scrollerBottom: el.getBoundingClientRect().bottom,
        dockTop: document
          .querySelector('.workspace-mobile-dock')!
          .getBoundingClientRect().top,
        lastBottom: last!.getBoundingClientRect().bottom,
      };
    });
  expect(dockGeometry.scrollerBottom).toBeLessThanOrEqual(
    dockGeometry.dockTop + 1,
  );
  expect(dockGeometry.lastBottom).toBeLessThan(dockGeometry.dockTop);
  await expect(
    mobile.getByRole('region', { name: 'linked payment columns' }),
  ).not.toBeVisible();
  await expect(
    mobile.getByRole('region', { name: 'invoice breakdown columns' }),
  ).not.toBeVisible();
  const cards = mobile.getByRole('list', { name: 'Linked payment records' });
  await expect(cards.getByText('SUCCEEDED', { exact: true })).toBeVisible();
  const mobileCardGeometry = await cards.evaluate((el) => ({
    overflow: el.scrollWidth > el.clientWidth,
    fields: Array.from(el.querySelectorAll('dl>div'), (field) => {
      const term = field.querySelector('dt')!.getBoundingClientRect();
      const val = field.querySelector('dd')!;
      const valueBounds = val.getBoundingClientRect();
      const range = document.createRange();
      const content = document
        .createTreeWalker(val, NodeFilter.SHOW_TEXT)
        .nextNode()!;
      range.selectNodeContents(content);
      return {
        stacked: valueBounds.top >= term.bottom,
        lines: range.getClientRects().length,
      };
    }),
  }));
  expect(mobileCardGeometry.overflow).toBe(false);
  expect(mobileCardGeometry.fields).toHaveLength(6);
  expect(
    mobileCardGeometry.fields.every(
      (field) => field.stacked && field.lines === 1,
    ),
  ).toBe(true);
  await shot(mobile, '09c-invoice-detail-scroll-end-phone');
  await mobile
    .getByRole('heading', { name: 'Invoice breakdown' })
    .evaluate((el) => el.scrollIntoView({ block: 'start' }));
  await mobile
    .locator('.workspace-content')
    .evaluate((el) => (el.scrollTop -= 80));
  await shot(mobile, '09d-invoice-breakdown-cards-phone');
  await mobile.setViewportSize({ width: 320, height: 640 });
  await expect(cards).toBeVisible();
  expect(await cards.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(
    true,
  );
  expect(
    await mobile
      .locator('.workspace-content')
      .evaluate((el) => el.scrollWidth <= el.clientWidth),
  ).toBe(true);

  await phone.close();
  await page.getByRole('button', { name: 'Sign out' }).click();
  await expect(
    page.getByRole('heading', { name: 'Welcome back' }),
  ).toBeVisible();
});

test('password recovery is neutral and expired verification is handled', async ({
  page,
}) => {
  await page.goto('/login');
  await page.getByRole('link', { name: 'Forgot password?' }).click();
  await page.getByLabel('Work email').fill('nobody@example.test');
  await page.getByRole('button', { name: 'Send reset link' }).click();
  await expect(
    page.getByRole('heading', { name: 'Check your email' }),
  ).toBeVisible();
  await expect(page.getByText(/If an account exists/)).toBeVisible();
  await page.goto('/verify-email?token=invalid');
  await expect(
    page.getByRole('heading', { name: /This link is invalid or has expired/ }),
  ).toBeVisible();
});
