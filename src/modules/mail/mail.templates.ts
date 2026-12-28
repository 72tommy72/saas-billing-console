import type { MailMessage } from './mail.service';

type Template = Omit<MailMessage, 'to'>;

const escapeHtml = (value: string): string =>
  value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');

function layout(input: {
  heading: string;
  paragraphs: string[];
  buttonLabel: string;
  link: string;
  footer: string;
}): string {
  const body = input.paragraphs
    .map((p) => `<p style="margin:0 0 16px">${escapeHtml(p)}</p>`)
    .join('');
  const link = escapeHtml(input.link);
  return `<!doctype html>
<html><body style="margin:0;padding:24px;background:#f6f7f9;font-family:Arial,Helvetica,sans-serif;color:#111827">
<table role="presentation" width="100%" style="max-width:560px;margin:0 auto;background:#ffffff;border-radius:8px;padding:32px">
<tr><td>
<h1 style="font-size:20px;margin:0 0 16px">${escapeHtml(input.heading)}</h1>
${body}
<p style="margin:24px 0"><a href="${link}" style="background:#4f46e5;color:#ffffff;text-decoration:none;padding:12px 20px;border-radius:6px;display:inline-block">${escapeHtml(input.buttonLabel)}</a></p>
<p style="margin:0 0 16px;font-size:13px;color:#6b7280">If the button does not work, paste this link into your browser:<br>${link}</p>
<p style="margin:0;font-size:13px;color:#6b7280">${escapeHtml(input.footer)}</p>
</td></tr></table>
</body></html>`;
}

export function passwordResetEmail(input: {
  appName: string;
  name: string | null;
  link: string;
  ttlMinutes: number;
}): Template {
  const greeting = input.name ? `Hi ${input.name},` : 'Hi,';
  const paragraphs = [
    greeting,
    `Someone asked to reset the password of your ${input.appName} account. Use the link below to choose a new one. It works once and expires in ${input.ttlMinutes} minutes.`,
    'Resetting your password signs you out on every device.',
  ];
  const footer =
    'If you did not ask for this, ignore this email: your password stays the same.';
  return {
    subject: `Reset your ${input.appName} password`,
    text: `${paragraphs.join('\n\n')}\n\n${input.link}\n\n${footer}\n`,
    html: layout({
      heading: 'Reset your password',
      paragraphs,
      buttonLabel: 'Choose a new password',
      link: input.link,
      footer,
    }),
  };
}

export type VerificationReason = 'welcome' | 'invited' | 'changed' | 'resend';

export function emailVerificationEmail(input: {
  appName: string;
  name: string | null;
  companyName: string;
  link: string;
  ttlHours: number;
  reason: VerificationReason;
}): Template {
  const greeting = input.name ? `Hi ${input.name},` : 'Hi,';
  const intro: Record<VerificationReason, string> = {
    welcome: `Welcome to ${input.appName}! Please confirm that this is your email address.`,
    invited: `You have been added to ${input.companyName} on ${input.appName}. Please confirm that this is your email address. Your administrator can tell you your password, or you can choose your own with "Forgot password" on the sign-in page.`,
    changed: `The email address of your ${input.appName} account was changed to this one. Please confirm it.`,
    resend: `Please confirm your email address for ${input.appName}.`,
  };
  const paragraphs = [
    greeting,
    intro[input.reason],
    `The link expires in ${input.ttlHours} hours.`,
  ];
  const footer =
    'If you do not recognise this account, you can ignore this email.';
  return {
    subject: `Confirm your email for ${input.appName}`,
    text: `${paragraphs.join('\n\n')}\n\n${input.link}\n\n${footer}\n`,
    html: layout({
      heading: 'Confirm your email address',
      paragraphs,
      buttonLabel: 'Confirm email',
      link: input.link,
      footer,
    }),
  };
}

export type SecurityEvent =
  | 'email_change_requested'
  | 'password_changed'
  | 'password_reset'
  | 'password_set_by_admin'
  | 'email_changed'
  | 'mfa_enabled'
  | 'mfa_disabled'
  | 'mfa_reset_by_admin'
  | 'recovery_codes_regenerated';

/** "Something changed on your account" notice, with a way out if it wasn't them. */
export function securityNoticeEmail(input: {
  appName: string;
  name: string | null;
  companyName: string;
  event: SecurityEvent;
  /** For email_changed: the new address, already masked. */
  newEmailMasked?: string;
  /** Where to reset the password. */
  link: string;
}): Template {
  const greeting = input.name ? `Hi ${input.name},` : 'Hi,';
  const what: Record<SecurityEvent, [subject: string, body: string]> = {
    email_change_requested: [
      'Someone asked to change your sign-in email',
      `A request was made to change the sign-in email of your account to ${input.newEmailMasked ?? 'a new address'}. Nothing changes until the link sent to that address is opened. If this wasn't you, reset your password now: that also cancels the request.`,
    ],
    password_changed: [
      'Your password was changed',
      'The password of your account was changed and every other session was signed out.',
    ],
    password_reset: [
      'Your password was reset',
      'The password of your account was reset with a link sent to this address, and every session was signed out.',
    ],
    password_set_by_admin: [
      'An administrator set a new password for you',
      `An administrator of ${input.companyName} set a new password for your account, and every session was signed out.`,
    ],
    email_changed: [
      'Your sign-in email was changed',
      `The email address of your account was changed to ${input.newEmailMasked ?? 'a new address'}. Account emails will no longer be sent here.`,
    ],
    mfa_enabled: [
      'Two-factor authentication is on',
      'Two-factor authentication was turned on for your account. Signing in now also needs a code from your authenticator app.',
    ],
    mfa_disabled: [
      'Two-factor authentication is off',
      'Two-factor authentication was turned off for your account.',
    ],
    mfa_reset_by_admin: [
      'Two-factor authentication was removed',
      `An administrator of ${input.companyName} removed two-factor authentication from your account and signed you out. You can set it up again from your account settings.`,
    ],
    recovery_codes_regenerated: [
      'New recovery codes were created',
      'New two-factor recovery codes were created for your account. The old codes no longer work.',
    ],
  };
  const [title, body] = what[input.event];
  const paragraphs = [greeting, body];
  const footer = `If this wasn't you, reset your password now and tell your ${input.appName} administrator.`;
  return {
    subject: `${input.appName}: ${title}`,
    text: `${paragraphs.join('\n\n')}\n\n${footer}\n${input.link}\n`,
    html: layout({
      heading: title,
      paragraphs,
      buttonLabel: 'Reset my password',
      link: input.link,
      footer,
    }),
  };
}

export function invitationEmail(input: {
  appName: string;
  companyName: string;
  inviterName: string | null;
  inviteeName: string | null;
  role: 'ADMIN' | 'USER';
  link: string;
  ttlDays: number;
}): Template {
  const greeting = input.inviteeName ? `Hi ${input.inviteeName},` : 'Hi,';
  const who = input.inviterName
    ? `${input.inviterName} invited you`
    : 'You have been invited';
  const roleText = input.role === 'ADMIN' ? 'an admin' : 'a member';
  const paragraphs = [
    greeting,
    `${who} to join ${input.companyName} on ${input.appName} as ${roleText}.`,
    `Accept the invitation to choose your password. The link works once and expires in ${input.ttlDays} days.`,
  ];
  const footer =
    "If you weren't expecting this invitation, you can ignore this email.";
  return {
    subject: `You're invited to join ${input.companyName} on ${input.appName}`,
    text: `${paragraphs.join('\n\n')}\n\n${input.link}\n\n${footer}\n`,
    html: layout({
      heading: `Join ${input.companyName}`,
      paragraphs,
      buttonLabel: 'Accept invitation',
      link: input.link,
      footer,
    }),
  };
}

export function emailChangeConfirmationEmail(input: {
  appName: string;
  name: string | null;
  link: string;
  ttlHours: number;
}): Template {
  const greeting = input.name ? `Hi ${input.name},` : 'Hi,';
  const paragraphs = [
    greeting,
    `Confirm that you want to use this address to sign in to ${input.appName}. Your sign-in email changes only after you open this link.`,
    `The link expires in ${input.ttlHours} hours.`,
  ];
  const footer = "If you didn't ask for this, ignore this email.";
  return {
    subject: `Confirm your new email for ${input.appName}`,
    text: `${paragraphs.join('\n\n')}\n\n${input.link}\n\n${footer}\n`,
    html: layout({
      heading: 'Confirm your new email address',
      paragraphs,
      buttonLabel: 'Confirm new email',
      link: input.link,
      footer,
    }),
  };
}
