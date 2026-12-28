import * as Joi from 'joi';
import { paginationKeys, PageQuery } from '../../../common/pagination';
import { emailSchema, passwordSchema } from '../../../common/validation';
import {
  ASSIGNABLE_ROLE_VALUES,
  AssignableRoleInput,
} from '../../user/validation/user.schemas';

export interface CreateInvitationInput {
  email: string;
  name?: string;
  role: AssignableRoleInput;
}

export const createInvitationSchema = Joi.object<CreateInvitationInput>({
  email: emailSchema.required(),
  name: Joi.string().trim().min(2).max(100),
  role: Joi.string()
    .valid(...ASSIGNABLE_ROLE_VALUES)
    .default('USER'),
});

export const INVITATION_STATE_FILTERS = [
  'pending',
  'expired',
  'accepted',
  'revoked',
] as const;
export type InvitationStateFilter = (typeof INVITATION_STATE_FILTERS)[number];

export interface ListInvitationsQuery extends PageQuery {
  status?: InvitationStateFilter;
}

export const listInvitationsQuerySchema = Joi.object<ListInvitationsQuery>({
  ...paginationKeys,
  status: Joi.string()
    .lowercase()
    .valid(...INVITATION_STATE_FILTERS),
});

const invitationTokenSchema = Joi.string()
  .trim()
  .pattern(/^[A-Za-z0-9_-]{20,200}$/)
  .messages({ 'string.pattern.base': 'token is malformed' });

export interface InvitationTokenInput {
  token: string;
}

export const invitationTokenBodySchema = Joi.object<InvitationTokenInput>({
  token: invitationTokenSchema.required(),
});

export interface AcceptInvitationInput {
  token: string;
  name: string;
  password: string;
}

export const acceptInvitationSchema = Joi.object<AcceptInvitationInput>({
  token: invitationTokenSchema.required(),
  name: Joi.string().trim().min(2).max(100).required(),
  password: passwordSchema.required(),
});
