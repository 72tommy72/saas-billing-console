import { Injectable, Logger } from '@nestjs/common';
import { AuditActorType } from '@prisma/client';
import type { AuthUser } from '../../common/app-request';
import { errorMessage } from '../../common/errors';
import { PrismaService } from '../../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { StripeService } from '../stripe/stripe.service';
import type { UpdateCompanyInput } from './validation/company.schemas';

export interface CompanyView {
  id: string;
  name: string;
  email: string;
  phone: string | null;
  address: string | null;
  hasBillingAccount: boolean;
  createdAt: Date;
  updatedAt: Date;
}

@Injectable()
export class CompanyService {
  private readonly logger = new Logger(CompanyService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly stripe: StripeService,
    private readonly audit: AuditService,
  ) {}

  async getCurrent(actor: AuthUser): Promise<CompanyView> {
    const company = await this.prisma.company.findUniqueOrThrow({
      where: { id: actor.companyId },
    });
    return toView(company);
  }

  async update(
    actor: AuthUser,
    input: UpdateCompanyInput,
  ): Promise<CompanyView> {
    const company = await this.prisma.$transaction(async (tx) => {
      const updated = await tx.company.update({
        where: { id: actor.companyId },
        data: input,
      });
      await this.audit.record(
        {
          companyId: actor.companyId,
          actorUserId: actor.id,
          actorType: AuditActorType.USER,
          action: 'company.updated',
          entityType: 'Company',
          entityId: actor.companyId,
          metadata: { fields: Object.keys(input) },
        },
        tx,
      );
      return updated;
    });

    // Keep the name/email printed on Stripe invoices in sync. The local record is the
    // source of truth for the profile, so a Stripe failure is logged, not surfaced.
    if (company.stripeCustomerId && (input.name || input.email)) {
      try {
        await this.stripe.updateCustomer(company.stripeCustomerId, {
          ...(input.name ? { name: input.name } : {}),
          ...(input.email ? { email: input.email } : {}),
        });
      } catch (error) {
        this.logger.warn({
          msg: 'failed to sync company profile to Stripe customer',
          companyId: company.id,
          error: errorMessage(error),
        });
      }
    }
    return toView(company);
  }
}

function toView(company: {
  id: string;
  name: string;
  email: string;
  phone: string | null;
  address: string | null;
  stripeCustomerId: string | null;
  createdAt: Date;
  updatedAt: Date;
}): CompanyView {
  return {
    id: company.id,
    name: company.name,
    email: company.email,
    phone: company.phone,
    address: company.address,
    hasBillingAccount: !!company.stripeCustomerId,
    createdAt: company.createdAt,
    updatedAt: company.updatedAt,
  };
}
