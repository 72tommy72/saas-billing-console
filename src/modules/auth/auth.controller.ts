import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Patch,
  Post,
  Res,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import type { Response } from 'express';
import type { AuthUser } from '../../common/app-request';
import { AllowWithoutMfa } from '../../common/decorators/allow-without-mfa.decorator';
import { AuthThrottle } from '../../common/decorators/auth-throttle.decorator';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { Public } from '../../common/decorators/public.decorator';
import { SESSION_COOKIE } from '../../common/guards/jwt-auth.guard';
import { JoiValidationPipe } from '../../common/pipes/joi-validation.pipe';
import { ApiJoiBody } from '../../common/swagger';
import { AuthService } from './auth.service';
import { EmailChangeService } from './email-change.service';
import { EmailVerificationService } from './email-verification.service';
import { PasswordResetService } from './password-reset.service';
import {
  ChangeEmailInput,
  changeEmailSchema,
  ChangePasswordInput,
  changePasswordSchema,
  ConfirmEmailChangeInput,
  confirmEmailChangeSchema,
  UpdateProfileInput,
  updateProfileSchema,
  ForgotPasswordInput,
  forgotPasswordSchema,
  LoginInput,
  loginSchema,
  MfaLoginInput,
  mfaLoginSchema,
  RefreshInput,
  refreshSchema,
  RegisterInput,
  registerSchema,
  ResetPasswordInput,
  resetPasswordSchema,
  VerifyEmailInput,
  verifyEmailSchema,
} from './validation/auth.schemas';

const RESET_REQUESTED_MESSAGE =
  'If an account exists for that email, a reset link is on its way.';

@ApiTags('Auth')
@Controller('auth')
export class AuthController {
  constructor(
    private readonly auth: AuthService,
    private readonly passwordReset: PasswordResetService,
    private readonly emailVerification: EmailVerificationService,
    private readonly emailChange: EmailChangeService,
  ) {}

  @Public()
  @AuthThrottle()
  @Post('register')
  @ApiOperation({
    summary:
      'Create a company account and its first admin user (emails a verification link)',
  })
  @ApiJoiBody(registerSchema)
  register(
    @Body(new JoiValidationPipe({ body: registerSchema })) body: RegisterInput,
  ) {
    return this.auth.register(body);
  }

  @Public()
  @AuthThrottle()
  @Post('login')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary:
      'Email + password -> token pair, or { mfaRequired, mfaToken } when two-factor is on',
  })
  @ApiJoiBody(loginSchema)
  async login(
    @Body(new JoiValidationPipe({ body: loginSchema })) body: LoginInput,
    @Res({ passthrough: true }) res: Response,
  ) {
    const result = await this.auth.login(body);
    // The console keeps no token in the browser, so the access token rides in an
    // httpOnly cookie that the auth guard reads back on every request.
    if ('accessToken' in result) {
      const maxAge = 8 * 60 * 60;
      res.setHeader(
        'Set-Cookie',
        `${SESSION_COOKIE}=${encodeURIComponent(result.accessToken)}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=${maxAge}`,
      );
    }
    return result;
  }

  @Public()
  @AuthThrottle()
  @Post('login/mfa')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary:
      'Second sign-in step: mfaToken + authenticator code (or a recovery code) -> token pair',
  })
  @ApiJoiBody(mfaLoginSchema)
  loginMfa(
    @Body(new JoiValidationPipe({ body: mfaLoginSchema })) body: MfaLoginInput,
  ) {
    return this.auth.completeMfaLogin(body.mfaToken, body.code);
  }

  @Public()
  @AuthThrottle()
  @Post('refresh')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Rotate a refresh token (single use) for a new token pair',
  })
  @ApiJoiBody(refreshSchema)
  refresh(
    @Body(new JoiValidationPipe({ body: refreshSchema })) body: RefreshInput,
  ) {
    return this.auth.refresh(body.refreshToken);
  }

  @AllowWithoutMfa()
  @Post('logout')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Revoke a refresh token' })
  @ApiJoiBody(refreshSchema)
  async logout(
    @CurrentUser() user: AuthUser,
    @Body(new JoiValidationPipe({ body: refreshSchema })) body: RefreshInput,
  ): Promise<void> {
    await this.auth.logout(user, body.refreshToken);
  }

  @AllowWithoutMfa()
  @Get('me')
  @ApiBearerAuth()
  @ApiOperation({
    summary:
      'The signed-in user and their company, with emailVerified and mfaEnabled',
  })
  me(@CurrentUser() user: AuthUser) {
    return this.auth.me(user);
  }

  @AllowWithoutMfa()
  @AuthThrottle()
  @Post('change-password')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Change own password (signs out all sessions)' })
  @ApiJoiBody(changePasswordSchema)
  async changePassword(
    @CurrentUser() user: AuthUser,
    @Body(new JoiValidationPipe({ body: changePasswordSchema }))
    body: ChangePasswordInput,
  ): Promise<void> {
    await this.auth.changePassword(user, body);
  }

  @Public()
  @AuthThrottle()
  @Post('forgot-password')
  @HttpCode(HttpStatus.ACCEPTED)
  @ApiOperation({
    summary:
      'Email a password-reset link. The answer is the same whether or not the account exists',
  })
  @ApiJoiBody(forgotPasswordSchema)
  forgotPassword(
    @Body(new JoiValidationPipe({ body: forgotPasswordSchema }))
    body: ForgotPasswordInput,
  ): { message: string } {
    this.passwordReset.request(body.email);
    return { message: RESET_REQUESTED_MESSAGE };
  }

  @Public()
  @AuthThrottle()
  @Post('reset-password')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({
    summary:
      'Set a new password with the emailed token (single use; signs out all sessions)',
  })
  @ApiJoiBody(resetPasswordSchema)
  async resetPassword(
    @Body(new JoiValidationPipe({ body: resetPasswordSchema }))
    body: ResetPasswordInput,
  ): Promise<void> {
    await this.passwordReset.reset(body.token, body.newPassword);
  }

  @Public()
  @AuthThrottle()
  @Post('verify-email')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Confirm an email address with the emailed token' })
  @ApiJoiBody(verifyEmailSchema)
  verifyEmail(
    @Body(new JoiValidationPipe({ body: verifyEmailSchema }))
    body: VerifyEmailInput,
  ) {
    return this.emailVerification.verify(body.token);
  }

  @AllowWithoutMfa()
  @AuthThrottle()
  @Post('resend-verification')
  @HttpCode(HttpStatus.ACCEPTED)
  @ApiBearerAuth()
  @ApiOperation({
    summary: 'Email a new verification link to the signed-in user',
  })
  async resendVerification(
    @CurrentUser() user: AuthUser,
  ): Promise<{ message: string }> {
    await this.emailVerification.resend(user);
    return { message: 'A new verification link is on its way.' };
  }

  @Patch('me')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Update your own profile (name)' })
  @ApiJoiBody(updateProfileSchema)
  updateProfile(
    @CurrentUser() user: AuthUser,
    @Body(new JoiValidationPipe({ body: updateProfileSchema }))
    body: UpdateProfileInput,
  ) {
    return this.auth.updateProfile(user, body);
  }

  @AllowWithoutMfa()
  @AuthThrottle()
  @Post('logout-others')
  @HttpCode(HttpStatus.OK)
  @ApiBearerAuth()
  @ApiOperation({
    summary:
      "Sign out every other device (refresh and access tokens). Send this device's refresh token; returns a new token pair for it",
  })
  @ApiJoiBody(refreshSchema)
  logoutOthers(
    @CurrentUser() user: AuthUser,
    @Body(new JoiValidationPipe({ body: refreshSchema })) body: RefreshInput,
  ) {
    return this.auth.logoutOthers(user, body.refreshToken);
  }

  @AuthThrottle()
  @Post('change-email')
  @HttpCode(HttpStatus.ACCEPTED)
  @ApiBearerAuth()
  @ApiOperation({
    summary:
      'Change your sign-in email (password required): a confirmation link goes to the new address',
  })
  @ApiJoiBody(changeEmailSchema)
  async changeEmail(
    @CurrentUser() user: AuthUser,
    @Body(new JoiValidationPipe({ body: changeEmailSchema }))
    body: ChangeEmailInput,
  ): Promise<{ message: string }> {
    await this.emailChange.request(user, body);
    return {
      message:
        'Check the new inbox: your email changes once you open the link we sent there.',
    };
  }

  @Public()
  @AuthThrottle()
  @Post('confirm-email-change')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Confirm a sign-in email change with the emailed token',
  })
  @ApiJoiBody(confirmEmailChangeSchema)
  confirmEmailChange(
    @Body(new JoiValidationPipe({ body: confirmEmailChangeSchema }))
    body: ConfirmEmailChangeInput,
  ) {
    return this.emailChange.confirm(body.token);
  }
}
