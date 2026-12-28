import { Body, Controller, HttpCode, HttpStatus, Post } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import type { AuthUser } from '../../../common/app-request';
import { AllowWithoutMfa } from '../../../common/decorators/allow-without-mfa.decorator';
import { AuthThrottle } from '../../../common/decorators/auth-throttle.decorator';
import { CurrentUser } from '../../../common/decorators/current-user.decorator';
import { JoiValidationPipe } from '../../../common/pipes/joi-validation.pipe';
import { ApiJoiBody } from '../../../common/swagger';
import {
  MfaCodeInput,
  mfaCodeSchema,
  MfaPasswordAndCodeInput,
  mfaPasswordAndCodeSchema,
} from '../validation/auth.schemas';
import { MfaService } from './mfa.service';

@ApiTags('Auth')
@ApiBearerAuth()
@Controller('auth/mfa')
export class MfaController {
  constructor(private readonly mfa: MfaService) {}

  @AllowWithoutMfa()
  @AuthThrottle()
  @Post('setup')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary:
      'Start two-factor setup: returns the secret and otpauth:// URL for the QR code',
  })
  setup(@CurrentUser() user: AuthUser) {
    return this.mfa.setup(user);
  }

  @AllowWithoutMfa()
  @AuthThrottle()
  @Post('enable')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary:
      'Confirm setup with the password and a code: returns 10 recovery codes (shown once) and a new token pair; other sessions are signed out',
  })
  @ApiJoiBody(mfaPasswordAndCodeSchema)
  enable(
    @CurrentUser() user: AuthUser,
    @Body(new JoiValidationPipe({ body: mfaPasswordAndCodeSchema }))
    body: MfaPasswordAndCodeInput,
  ) {
    return this.mfa.enable(user, body);
  }

  @AuthThrottle()
  @Post('disable')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({
    summary:
      'Turn two-factor off (password + code). Not allowed for SUPER_ADMIN while it is required',
  })
  @ApiJoiBody(mfaPasswordAndCodeSchema)
  async disable(
    @CurrentUser() user: AuthUser,
    @Body(new JoiValidationPipe({ body: mfaPasswordAndCodeSchema }))
    body: MfaPasswordAndCodeInput,
  ): Promise<void> {
    await this.mfa.disable(user, body);
  }

  @AuthThrottle()
  @Post('recovery-codes')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary:
      'Replace all recovery codes (requires an authenticator code); returns the new ones once',
  })
  @ApiJoiBody(mfaCodeSchema)
  regenerateRecoveryCodes(
    @CurrentUser() user: AuthUser,
    @Body(new JoiValidationPipe({ body: mfaCodeSchema })) body: MfaCodeInput,
  ) {
    return this.mfa.regenerateRecoveryCodes(user, body.code);
  }
}
