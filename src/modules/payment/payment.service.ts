import { Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import type { AuthUser } from '../../common/app-request';
import { Page, pageArgs, toPage } from '../../common/pagination';
import { PrismaService } from '../../prisma/prisma.service';
import type { ListPaymentsQuery } from './validation/payment.schemas';

const paymentSelect = {
  id: true,
  amount: true,
  amountRefunded: true,
  currency: true,
  status: true,
  failureMessage: true,
  paidAt: true,
  createdAt: true,
  updatedAt: true,
  invoice: { select: { id: true, number: true } },
} satisfies Prisma.PaymentSelect;

export type PaymentView = Prisma.PaymentGetPayload<{
  select: typeof paymentSelect;
}>;

/** Read-only, tenant-scoped access to payments. */
@Injectable()
export class PaymentService {
  constructor(private readonly prisma: PrismaService) {}

  async list(
    actor: AuthUser,
    query: ListPaymentsQuery,
  ): Promise<Page<PaymentView>> {
    const rows = await this.prisma.payment.findMany({
      where: {
        companyId: actor.companyId,
        ...(query.status ? { status: query.status } : {}),
      },
      select: paymentSelect,
      ...pageArgs(query),
    });
    return toPage(rows, query.limit);
  }

  async get(actor: AuthUser, id: string): Promise<PaymentView> {
    const payment = await this.prisma.payment.findFirst({
      where: { id, companyId: actor.companyId },
      select: paymentSelect,
    });
    if (!payment) {
      throw new NotFoundException({
        code: 'PAYMENT_NOT_FOUND',
        message: 'Payment not found',
      });
    }
    return payment;
  }
}
