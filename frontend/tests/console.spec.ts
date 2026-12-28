import { createHmac } from 'node:crypto';
import { test, expect, devices } from '@playwright/test';
import type { Page } from '@playwright/test';
import { mkdir } from 'node:fs/promises';

const preview = process.env.BILLING_SCREENSHOT_DIR;
const inviteeEmail = 'newhire@acme.example';
const platformEmail = 'ops@platform.example';
const platformPassword = 'LocalPlatform482!';
const platformSecret = 'JBSWY3DPEHPK3PXPJBSWY3DPEHPK3PXP';

async function shot(page: Page, name: string) {
  if (preview) {
    await mkdir(preview, { recursive: true });
    await page.evaluate(() => document.fonts.ready);
    await page.screenshot({
      path: `${preview}/${name}.png`,
      fullPage: !name.includes('-phone') && !name.includes('dialog'),
      animations: 'disabled',
    });
  }
}
function base32Decode(input: string) {
  const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
  let bits = 0;
  let value = 0;
  const bytes: number[] = [];
  for (const char of input.replace(/[\s=-]/g, '').toUpperCase()) {
    value = (value << 5) | alphabet.indexOf(char);
    bits += 5;
    if (bits >= 8) {
      bytes.push((value >>> (bits - 8)) & 0xff);
      bits -= 8;
    }
  }
  return Buffer.from(bytes);
}
function totp(secret: string, at = Date.now()) {
  const counter = Math.floor(at / 30_000);
  const buffer = Buffer.alloc(8);
  buffer.writeUInt32BE(Math.floor(counter / 2 ** 32), 0);
  buffer.writeUInt32BE(counter % 2 ** 32, 4);
  const digest = createHmac('sha1', base32Decode(secret))
    .update(buffer)
    .digest();
  const offset = digest[digest.length - 1] & 0xf;
  const code =
    ((digest[offset] & 0x7f) << 24) |
    (digest[offset + 1] << 16) |
    (digest[offset + 2] << 8) |
    digest[offset + 3];
  return String(code % 1_000_000).padStart(6, '0');
}
async function signIn(page: Page, email: string, password: string) {
  await page.goto('/login');
  await page.getByLabel('Email', { exact: true }).fill(email);
  await page.getByLabel('Password', { exact: true }).fill(password);
  await page.getByRole('button', { name: 'Log in' }).click();
}
async function signInWithMfa(page: Page) {
  await signIn(page, platformEmail, platformPassword);
  await expect(
    page.getByRole('heading', { name: /two-step|verification/i }).first(),
  ).toBeVisible({ timeout: 15_000 });
  const code = totp(platformSecret);
  for (let index = 0; index < 6; index++)
    await page.locator(`#otp-${index}`).fill(code[index]);
  await page.getByRole('button', { name: 'Verify' }).click();
  await expect(
    page.getByRole('heading', { name: 'Plan features' }),
  ).toBeVisible({ timeout: 15_000 });
}

test('team, payments, audit log, company settings and account security', async ({
  page,
}) => {
  await signIn(page, 'sara@acme.example', 'LocalDemo482!');
  await expect(
    page.getByRole('heading', { name: 'Plan features' }),
  ).toBeVisible();

  await page.goto('/team');
  await expect(
    page.getByRole('heading', { name: 'Team', exact: true }),
  ).toBeVisible();
  await expect(page.getByText(/seats used on the .* plan/)).toBeVisible();
  await expect(
    page.getByRole('table').getByText('Sara Ahmed').first(),
  ).toBeVisible();
  await shot(page, '10-team-desktop');
  const phone = await page
    .context()
    .browser()!
    .newContext({
      ...devices['iPhone 13'],
      storageState: await page.context().storageState(),
    });
  const mobile = await phone.newPage();
  await mobile.goto('/team');
  await expect(
    mobile.getByRole('heading', { name: 'Team', exact: true }),
  ).toBeVisible();
  await expect(
    mobile.getByRole('list', { name: 'Workspace members' }),
  ).toBeVisible();
  expect(
    await mobile
      .locator('.workspace-content')
      .evaluate((el) => el.scrollWidth <= el.clientWidth),
  ).toBe(true);
  await shot(mobile, '10-team-phone');
  await mobile
    .getByRole('list', { name: 'Workspace members' })
    .first()
    .waitFor();
  await mobile
    .getByText('Workspace Members', { exact: true })
    .first()
    .scrollIntoViewIfNeeded();
  await shot(mobile, '10d-team-members-phone');

  // Earlier failed runs may have left invitations behind; clear them so seats are free.
  for (let attempt = 0; attempt < 5; attempt++) {
    const stale = page
      .getByRole('listitem')
      .filter({ hasText: /qa-\d+@acme\.example/ })
      .first();
    if (!(await stale.isVisible().catch(() => false))) break;
    await stale.getByRole('button', { name: 'Revoke' }).click();
    await page.getByRole('button', { name: 'Revoke invitation' }).click();
    await expect(page.getByRole('status').first()).toContainText('revoked', {
      timeout: 15_000,
    });
  }
  const inviteEmail = `qa-${Date.now()}@acme.example`;
  await page.getByRole('button', { name: 'Invite member' }).click();
  await expect(
    page.getByRole('heading', { name: 'Invite a team member' }),
  ).toBeVisible();
  await page.getByLabel('Work email').fill(inviteEmail);
  await page.getByLabel('Full name').fill('QA Invitee');
  await page.locator('input[name="role"]').nth(1).check({ force: true });
  await shot(page, '10b-invite-dialog-desktop');
  await page.getByRole('button', { name: 'Send invitation' }).click();
  await expect(page.getByRole('status').first()).toContainText(inviteEmail, {
    timeout: 15_000,
  });
  await expect(
    page.getByText("You've reached your plan's seat limit."),
  ).toBeVisible();
  await expect(
    page.getByRole('button', { name: 'Invite member' }),
  ).toBeDisabled();
  await shot(page, '10c-team-cap-desktop');
  const row = page.getByRole('listitem').filter({ hasText: inviteEmail });
  await row.getByRole('button', { name: 'Revoke' }).click();
  await page.getByRole('button', { name: 'Revoke invitation' }).click();
  await expect(page.getByRole('status').first()).toContainText('revoked', {
    timeout: 15_000,
  });
  await expect(
    page.getByRole('button', { name: 'Invite member' }),
  ).toBeEnabled();
  await phone.close();

  await page.goto('/payments');
  await expect(page.getByRole('heading', { name: 'Payments' })).toBeVisible();
  await page.getByRole('button', { name: /Succeeded/ }).click();
  await expect(page.getByText('Linked to invoice').first()).toBeVisible();
  await shot(page, '11-payments-desktop');
  const paymentsPhone = await page
    .context()
    .browser()!
    .newContext({
      ...devices['iPhone 13'],
      storageState: await page.context().storageState(),
    });
  const mp = await paymentsPhone.newPage();
  await mp.goto('/payments');
  await expect(mp.getByRole('list', { name: 'Payment records' })).toBeVisible();
  await shot(mp, '11-payments-phone');
  await paymentsPhone.close();

  await page.goto('/audit-log');
  await expect(
    page.getByRole('heading', { name: 'Audit log', exact: true }),
  ).toBeVisible();
  await page.getByRole('button', { name: 'Show details' }).first().click();
  await expect(page.getByText('Payload').first()).toBeVisible();
  await shot(page, '12-audit-expanded-desktop');
  await page.getByLabel('Entity type').selectOption('Invitation');
  await expect(page.getByText('invitation.created').first()).toBeVisible({
    timeout: 15_000,
  });
  await shot(page, '12b-audit-filtered-desktop');
  const auditPhone = await page
    .context()
    .browser()!
    .newContext({
      ...devices['iPhone 13'],
      storageState: await page.context().storageState(),
    });
  const ap = await auditPhone.newPage();
  await ap.goto('/audit-log');
  await expect(ap.getByRole('list', { name: 'Audit records' })).toBeVisible();
  await shot(ap, '12c-audit-phone');
  await auditPhone.close();

  await page.goto('/settings');
  await expect(page.getByRole('heading', { name: 'Settings' })).toBeVisible();
  const phoneNumber = `+1 (555) 010-${String(Date.now()).slice(-4)}`;
  await page.getByLabel('Phone').fill(phoneNumber);
  await page.getByRole('button', { name: 'Save changes' }).click();
  await expect(page.getByRole('status').first()).toContainText(
    'Company profile updated',
    { timeout: 15_000 },
  );
  await shot(page, '13-settings-desktop');

  await page.goto('/settings/security');
  await expect(
    page.getByRole('heading', { name: 'My account & security' }),
  ).toBeVisible();
  await page.getByLabel('New password', { exact: true }).fill('LocalDemo482!');
  await expect(page.getByText('8+ characters')).toBeVisible();
  await page.getByLabel('Confirm new password').fill('LocalDemo482!');
  await expect(page.getByText('The new passwords do not match.')).toBeHidden();
  await shot(page, '13b-security-desktop');
  const securityPhone = await page
    .context()
    .browser()!
    .newContext({
      ...devices['iPhone 13'],
      storageState: await page.context().storageState(),
    });
  const sp = await securityPhone.newPage();
  await sp.goto('/settings/security');
  await expect(
    sp.getByRole('heading', { name: 'My account & security' }),
  ).toBeVisible();
  await shot(sp, '13c-security-phone');
  await securityPhone.close();
  const setupButton = page.getByRole('button', { name: 'Set up two-factor' });
  if (await setupButton.isVisible()) {
    await setupButton.click();
    await expect(page.getByAltText('Two-factor setup QR code')).toBeVisible({
      timeout: 15_000,
    });
    await shot(page, '13d-mfa-setup-desktop');
    await page.getByRole('button', { name: 'Cancel' }).click();
  }
  await page.getByRole('button', { name: 'Sign out', exact: true }).click();
  await expect(
    page.getByRole('heading', { name: 'Welcome back' }),
  ).toBeVisible();
});

test('platform console: metrics, companies, plans, webhooks, audit, reconciliation', async ({
  page,
}) => {
  await signInWithMfa(page);
  await page.goto('/admin');
  await expect(
    page.getByRole('heading', { name: 'Admin overview' }),
  ).toBeVisible();
  await expect(page.getByText('Subscriptions by status')).toBeVisible();
  await expect(page.getByText('Active companies')).toBeVisible();
  await shot(page, '14-admin-overview-desktop');

  await page.goto('/admin/companies');
  await expect(page.getByRole('heading', { name: 'Companies' })).toBeVisible();
  await page.getByLabel('Search companies').fill('Globex');
  const globex = page.getByRole('row').filter({ hasText: 'Globex Ltd' });
  await expect(globex).toBeVisible({ timeout: 15_000 });
  await shot(page, '15-companies-desktop');
  await globex.getByRole('button', { name: 'Deactivate' }).click();
  await page.getByRole('button', { name: 'Deactivate company' }).click();
  await expect(page.getByRole('status').first()).toContainText('deactivated', {
    timeout: 15_000,
  });
  await page.getByRole('checkbox', { name: 'Show deactivated' }).check();
  await page.getByLabel('Search companies').fill('Globex');
  const deactivated = page.getByRole('row').filter({ hasText: 'Globex Ltd' });
  await deactivated.getByRole('button', { name: 'Reactivate' }).click();
  await page.getByRole('button', { name: 'Reactivate company' }).click();
  await expect(page.getByRole('status').first()).toContainText('active', {
    timeout: 15_000,
  });

  await page.goto('/admin/plans');
  await expect(
    page.getByRole('heading', { name: 'Plans catalogue' }),
  ).toBeVisible();
  await expect(
    page.getByRole('table').getByText('Pro', { exact: true }),
  ).toBeVisible();
  await shot(page, '16-plans-desktop');
  await page.getByRole('link', { name: 'Edit Pro', exact: true }).click();
  await expect(
    page.getByRole('heading', { name: 'Plan editor' }),
  ).toBeVisible();
  await expect(page.getByRole('button', { name: 'Save plan' })).toBeDisabled();
  await shot(page, '16b-plan-editor-desktop');

  await page.goto('/admin/webhooks?status=FAILED');
  await expect(
    page.getByRole('heading', { name: 'Webhook events' }),
  ).toBeVisible();
  await expect(page.getByText('FAILED').first()).toBeVisible({
    timeout: 15_000,
  });
  await shot(page, '17-webhooks-desktop');
  await page.locator('table tbody a').first().click();
  await expect(
    page.getByRole('heading', { name: 'Stripe event payload' }),
  ).toBeVisible();
  await shot(page, '17b-webhook-detail-desktop');
  const retry = page.getByRole('button', { name: 'Re-process event' });
  if (await retry.isVisible()) {
    await retry.click();
    await expect(page.getByRole('status').first()).toBeVisible({
      timeout: 20_000,
    });
  }

  await page.goto('/admin/audit-log');
  await expect(
    page.getByRole('heading', { name: 'Platform audit log' }),
  ).toBeVisible();
  await shot(page, '18-platform-audit-desktop');

  await page.goto('/admin/reconciliation');
  await expect(
    page.getByRole('heading', { name: 'Stripe reconciliation' }),
  ).toBeVisible();
  await page.getByRole('button', { name: 'Run reconciliation' }).click();
  await expect(page.getByText('Checked', { exact: true })).toBeVisible({
    timeout: 30_000,
  });
  await shot(page, '19-reconciliation-desktop');
  await page.getByRole('button', { name: 'Sign out', exact: true }).click();
});

test('public pricing page, invitation link and email-change confirmation', async ({
  page,
}) => {
  await page.goto('/pricing');
  await expect(
    page.getByRole('heading', {
      name: 'Simple pricing that grows with your team',
    }),
  ).toBeVisible();
  const monthly = await page
    .getByRole('heading', { name: 'Pro', exact: true })
    .locator('..')
    .textContent();
  await shot(page, '20-pricing-desktop');
  const phone = await page
    .context()
    .browser()!
    .newContext({ ...devices['iPhone 13'] });
  const mobile = await phone.newPage();
  await mobile.goto('/pricing');
  await expect(
    mobile.getByRole('heading', {
      name: 'Simple pricing that grows with your team',
    }),
  ).toBeVisible();
  await shot(mobile, '20b-pricing-phone');
  await phone.close();
  await page.getByRole('button', { name: /Annual billing/ }).click();
  await expect(
    page.getByRole('button', { name: /Annual billing/ }),
  ).toHaveAttribute('aria-pressed', 'true');
  expect(monthly).toBeTruthy();
  await shot(page, '20c-pricing-annual-desktop');

  await page.goto(
    '/accept-invitation?token=demo-invitation-token-acme-newhire-0001',
  );
  await expect(
    page.getByRole('heading', { name: 'Join Acme Inc.' }),
  ).toBeVisible({ timeout: 15_000 });
  await expect(page.getByLabel('Work email')).toHaveValue(inviteeEmail);
  await shot(page, '21-accept-invitation-desktop');

  await page.goto('/accept-invitation?token=this-token-does-not-exist-000000');
  await expect(
    page.getByRole('heading', { name: "This invitation can't be used" }),
  ).toBeVisible({ timeout: 15_000 });
  await shot(page, '21b-accept-invitation-invalid-desktop');

  await page.goto(
    '/confirm-email-change?token=this-token-does-not-exist-000000',
  );
  await page.getByRole('button', { name: 'Confirm new email' }).click();
  await expect(
    page.getByRole('heading', { name: 'This link is invalid or has expired' }),
  ).toBeVisible();
  await shot(page, '22-confirm-email-change-invalid-desktop');
});
