import * as Joi from 'joi';
import { emailSchema, passwordSchema } from '../../../common/validation';

export interface RegisterInput {
  companyName: string;
  companyEmail?: string;
  name: string;
  email: string;
  password: string;
}

export const registerSchema = Joi.object<RegisterInput>({
  companyName: Joi.string().trim().min(2).max(100).required(),
  companyEmail: emailSchema,
  name: Joi.string().trim().min(2).max(100).required(),
  email: emailSchema.required(),
  password: passwordSchema.required(),
});

export interface LoginInput {
  email: string;
  password: string;
  /** The console's "Remember this device" switch. */
  remember?: boolean;
}

export const loginSchema = Joi.object<LoginInput>({
  email: emailSchema.required(),
  // Deliberately no complexity rules here: never reveal the policy on login.
  password: Joi.string().min(1).max(200).required(),
  remember: Joi.boolean().optional(),
});

export interface RefreshInput {
  refreshToken: string;
}

export const refreshSchema = Joi.object<RefreshInput>({
  refreshToken: Joi.string().min(20).max(200).required(),
});

export interface ChangePasswordInput {
  currentPassword: string;
  newPassword: string;
}

export const changePasswordSchema = Joi.object<ChangePasswordInput>({
  currentPassword: Joi.string().min(1).max(200).required(),
  newPassword: passwordSchema
    .required()
    .invalid(Joi.ref('currentPassword'))
    .messages({
      'any.invalid': 'newPassword must differ from currentPassword',
    }),
});

/** Emailed single-use tokens are 43 base64url characters. */
const emailedTokenSchema = Joi.string()
  .trim()
  .pattern(/^[A-Za-z0-9_-]{20,200}$/)
  .messages({ 'string.pattern.base': 'token is malformed' });

/** A 6-digit authenticator code, or a recovery code such as `abcde-fghjk`. */
const mfaCodeValue = Joi.string().trim().min(6).max(20);

export interface ForgotPasswordInput {
  email: string;
}

export const forgotPasswordSchema = Joi.object<ForgotPasswordInput>({
  email: emailSchema.required(),
});

export interface ResetPasswordInput {
  token: string;
  newPassword: string;
}

export const resetPasswordSchema = Joi.object<ResetPasswordInput>({
  token: emailedTokenSchema.required(),
  newPassword: passwordSchema.required(),
});

export interface VerifyEmailInput {
  token: string;
}

export const verifyEmailSchema = Joi.object<VerifyEmailInput>({
  token: emailedTokenSchema.required(),
});

export interface MfaLoginInput {
  mfaToken: string;
  code: string;
}

export const mfaLoginSchema = Joi.object<MfaLoginInput>({
  mfaToken: Joi.string().min(20).max(2000).required(),
  code: mfaCodeValue.required(),
});

export interface MfaCodeInput {
  code: string;
}

export const mfaCodeSchema = Joi.object<MfaCodeInput>({
  code: mfaCodeValue.required(),
});

/** Turning two-factor on or off needs the password as well as a code. */
export interface MfaPasswordAndCodeInput {
  password: string;
  code: string;
}

export const mfaPasswordAndCodeSchema = Joi.object<MfaPasswordAndCodeInput>({
  password: Joi.string().min(1).max(200).required(),
  code: mfaCodeValue.required(),
});

export interface UpdateProfileInput {
  name: string;
}

export const updateProfileSchema = Joi.object<UpdateProfileInput>({
  name: Joi.string().trim().min(2).max(100).required(),
});

export interface ChangeEmailInput {
  newEmail: string;
  password: string;
}

export const changeEmailSchema = Joi.object<ChangeEmailInput>({
  newEmail: emailSchema.required(),
  password: Joi.string().min(1).max(200).required(),
});

export interface ConfirmEmailChangeInput {
  token: string;
}

export const confirmEmailChangeSchema = Joi.object<ConfirmEmailChangeInput>({
  token: emailedTokenSchema.required(),
});
