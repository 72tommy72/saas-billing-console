import {
  Controller,
  Get,
  ServiceUnavailableException,
  VERSION_NEUTRAL,
} from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { SkipThrottle } from '@nestjs/throttler';
import { Public } from '../../common/decorators/public.decorator';
import { PrismaService } from '../../prisma/prisma.service';

/** Liveness + readiness probe for load balancers, Docker and orchestrators. */
@ApiTags('Health')
@Public()
@SkipThrottle()
@Controller({ path: 'health', version: VERSION_NEUTRAL })
export class HealthController {
  constructor(private readonly prisma: PrismaService) {}

  @Get()
  @ApiOperation({
    summary:
      'Returns 200 when the API and its database are reachable, 503 otherwise',
  })
  async check() {
    try {
      await this.prisma.$queryRaw`SELECT 1`;
    } catch {
      throw new ServiceUnavailableException({
        code: 'UNHEALTHY',
        message: 'Database unreachable',
        details: { database: 'down' },
      });
    }
    return {
      status: 'ok',
      checks: { database: 'up' },
      uptimeSeconds: Math.round(process.uptime()),
    };
  }
}
