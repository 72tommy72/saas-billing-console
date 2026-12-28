import { Injectable, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { Prisma, PrismaClient } from '@prisma/client';

@Injectable()
export class PrismaService
  extends PrismaClient
  implements OnModuleInit, OnModuleDestroy
{
  constructor() {
    super({
      // Credentials are never returned by any query unless it explicitly selects them
      // (`omit: { password: false }` or a `select`): the password hash, the encrypted
      // TOTP secret and the recovery-code hashes.
      omit: {
        user: { password: true, mfaSecret: true, mfaRecoveryCodes: true },
      },
    });
  }

  async onModuleInit(): Promise<void> {
    await this.$connect();
  }

  async onModuleDestroy(): Promise<void> {
    await this.$disconnect();
  }
}

/** The client handed to `$transaction(async (tx) => ...)` callbacks. */
export type PrismaTx = Prisma.TransactionClient;

/** Either the root client or a transaction client (PrismaService is assignable to it). */
export type Db = Prisma.TransactionClient;
