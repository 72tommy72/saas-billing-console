import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import * as bcrypt from 'bcrypt';
import type { EnvVars } from '../../config/env.validation';

const BCRYPT_HASH = /^\$2[aby]\$\d{2}\$/;

@Injectable()
export class PasswordService {
  private readonly rounds: number;
  /** Compared against when the user does not exist, so timing does not reveal accounts. */
  private readonly dummyHash: string;

  constructor(config: ConfigService<EnvVars, true>) {
    this.rounds = config.get('BCRYPT_ROUNDS', { infer: true });
    this.dummyHash = bcrypt.hashSync('dummy-password-for-timing', this.rounds);
  }

  hash(plain: string): Promise<string> {
    return bcrypt.hash(plain, this.rounds);
  }

  /** Never accepts a non-bcrypt (e.g. legacy plaintext) stored value. */
  async verify(
    plain: string,
    hash: string | null | undefined,
  ): Promise<boolean> {
    if (!hash || !BCRYPT_HASH.test(hash)) {
      await bcrypt.compare(plain, this.dummyHash);
      return false;
    }
    return bcrypt.compare(plain, hash);
  }

  static isHash(value: string): boolean {
    return BCRYPT_HASH.test(value);
  }
}
