import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { BackgroundTasks } from '../../common/background/background-tasks.service';
import { maskEmail } from '../../common/crypto';
import type { EnvVars } from '../../config/env.validation';
import { PrismaService } from '../../prisma/prisma.service';
import { MailService } from '../mail/mail.service';
import { SecurityEvent, securityNoticeEmail } from '../mail/mail.templates';

/**
 * Tells users about security-relevant changes to their account (password, sign-in
 * email, two-factor), so a takeover does not go unnoticed. Call after the change has
 * committed; delivery happens in the background.
 */
@Injectable()
export class SecurityNotifier {
  private readonly appName: string;
  private readonly frontendUrl: string;

  constructor(
    private readonly prisma: PrismaService,
    private readonly mail: MailService,
    private readonly background: BackgroundTasks,
    config: ConfigService<EnvVars, true>,
  ) {
    this.appName = config.get('APP_NAME', { infer: true });
    this.frontendUrl = config
      .get('FRONTEND_URL', { infer: true })
      .replace(/\/+$/, '');
  }

  /**
   * @param options.to Send to this address instead of the user's current one (for an
   *   email change, the OLD address is the one that must hear about it).
   */
  notify(
    userId: string,
    event: SecurityEvent,
    options: { to?: string; newEmail?: string } = {},
  ): void {
    this.background.run(`security-notice:${event}`, async () => {
      const user = await this.prisma.user.findUnique({
        where: { id: userId },
        select: {
          email: true,
          name: true,
          company: { select: { name: true } },
        },
      });
      if (!user) return;
      await this.mail.send({
        to: options.to ?? user.email,
        ...securityNoticeEmail({
          appName: this.appName,
          name: user.name,
          companyName: user.company.name,
          event,
          newEmailMasked: options.newEmail
            ? maskEmail(options.newEmail)
            : undefined,
          link: `${this.frontendUrl}/forgot-password`,
        }),
      });
    });
  }
}
