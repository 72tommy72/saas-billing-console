import type { MailMessage } from '../../src/modules/mail/mail.service';

/** Replaces MailService in e2e tests: messages are kept in memory instead of sent. */
export class FakeMailService {
  readonly sent: MailMessage[] = [];

  send(message: MailMessage): Promise<void> {
    this.sent.push(message);
    return Promise.resolve();
  }

  reset(): void {
    this.sent.length = 0;
  }

  to(address: string): MailMessage[] {
    return this.sent.filter((m) => m.to === address);
  }

  /** The token from the newest link to `path` (e.g. `/reset-password`) sent to `address`. */
  tokenFrom(address: string, path: string): string {
    const messages = this.to(address).filter((m) => m.text.includes(path));
    const last = messages[messages.length - 1];
    if (!last) throw new Error(`No ${path} email was sent to ${address}`);
    const match = new RegExp(
      `${path.replace(/[/]/g, '\\/')}\\?token=([A-Za-z0-9_-]+)`,
    ).exec(last.text);
    if (!match) throw new Error(`No token in the ${path} email`);
    return match[1];
  }
}
