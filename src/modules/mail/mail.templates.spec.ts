import {
  emailChangeConfirmationEmail,
  emailVerificationEmail,
  invitationEmail,
  passwordResetEmail,
  securityNoticeEmail,
} from './mail.templates';

describe('email templates', () => {
  it('password reset: subject, link, expiry, and a text part', () => {
    const mail = passwordResetEmail({
      appName: 'Acme Billing',
      name: 'Jane',
      link: 'https://app.example.com/reset-password?token=abc',
      ttlMinutes: 30,
    });
    expect(mail.subject).toBe('Reset your Acme Billing password');
    expect(mail.text).toContain('Hi Jane,');
    expect(mail.text).toContain(
      'https://app.example.com/reset-password?token=abc',
    );
    expect(mail.text).toContain('30 minutes');
    expect(mail.html).toContain(
      'href="https://app.example.com/reset-password?token=abc"',
    );
  });

  it('escapes user-controlled values in HTML', () => {
    const mail = emailVerificationEmail({
      appName: 'Acme',
      name: '<script>alert(1)</script>',
      companyName: 'Evil "Corp" & <b>Co</b>',
      link: 'https://app.example.com/verify-email?token=abc',
      ttlHours: 48,
      reason: 'invited',
    });
    expect(mail.html).not.toContain('<script>');
    expect(mail.html).toContain('&lt;script&gt;');
    expect(mail.html).toContain(
      'Evil &quot;Corp&quot; &amp; &lt;b&gt;Co&lt;/b&gt;',
    );
    expect(mail.text).toContain('You have been added to Evil "Corp"');
  });

  it('words the verification email for each reason', () => {
    const base = {
      appName: 'Acme',
      name: null,
      companyName: 'Co',
      link: 'https://x.test/verify-email?token=t',
      ttlHours: 48,
    };
    expect(emailVerificationEmail({ ...base, reason: 'welcome' }).text).toMatch(
      /^Hi,\n\nWelcome to Acme!/,
    );
    expect(
      emailVerificationEmail({ ...base, reason: 'changed' }).text,
    ).toContain('was changed to this one');
  });

  it('invitation: names the company, inviter and role, and escapes them', () => {
    const mail = invitationEmail({
      appName: 'Acme Billing',
      companyName: 'Globex <Inc>',
      inviterName: 'Sara',
      inviteeName: null,
      role: 'USER',
      link: 'https://app.example.com/accept-invitation?token=abc',
      ttlDays: 7,
    });
    expect(mail.subject).toBe(
      "You're invited to join Globex <Inc> on Acme Billing",
    );
    expect(mail.text).toContain('Sara invited you to join Globex <Inc>');
    expect(mail.text).toContain('as a member');
    expect(mail.text).toContain('expires in 7 days');
    expect(mail.html).toContain('Globex &lt;Inc&gt;');
    expect(mail.html).not.toContain('Globex <Inc>');
  });

  it('email change: confirmation link and the notice to the old address', () => {
    const confirm = emailChangeConfirmationEmail({
      appName: 'Acme',
      name: 'Sara',
      link: 'https://x.test/confirm-email-change?token=t',
      ttlHours: 48,
    });
    expect(confirm.text).toContain('only after you open this link');
    const notice = securityNoticeEmail({
      appName: 'Acme',
      name: 'Sara',
      companyName: 'Co',
      event: 'email_change_requested',
      newEmailMasked: 'n***@example.com',
      link: 'https://x.test/forgot-password',
    });
    expect(notice.subject).toBe(
      'Acme: Someone asked to change your sign-in email',
    );
    expect(notice.text).toContain('n***@example.com');
  });
});
