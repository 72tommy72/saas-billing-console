import { Role } from '@prisma/client';
import * as Joi from 'joi';
import { paginationKeys, PageQuery } from '../../../common/pagination';
import { emailSchema, passwordSchema } from '../../../common/validation';

/**
 * Roles a company admin may assign. `admin`/`member` are accepted for backward
 * compatibility with the original API contract and mapped to ADMIN/USER.
 * SUPER_ADMIN can never be assigned through the API.
 */
export const ASSIGNABLE_ROLE_VALUES = [
  'ADMIN',
  'USER',
  'admin',
  'member',
] as const;
export type AssignableRoleInput = (typeof ASSIGNABLE_ROLE_VALUES)[number];

export function toRole(input: AssignableRoleInput): Role {
  return input === 'ADMIN' || input === 'admin' ? Role.ADMIN : Role.USER;
}

const roleSchema = Joi.string().valid(...ASSIGNABLE_ROLE_VALUES);

export interface CreateUserInput {
  name: string;
  email: string;
  password: string;
  role: AssignableRoleInput;
}

export const createUserSchema = Joi.object<CreateUserInput>({
  name: Joi.string().trim().min(2).max(100).required(),
  email: emailSchema.required(),
  password: passwordSchema.required(),
  role: roleSchema.default('USER'),
});

export interface UpdateUserInput {
  name?: string;
  email?: string;
  password?: string;
  role?: AssignableRoleInput;
}

export const updateUserSchema = Joi.object<UpdateUserInput>({
  name: Joi.string().trim().min(2).max(100),
  email: emailSchema,
  password: passwordSchema,
  role: roleSchema,
}).min(1);

export type ListUsersQuery = PageQuery;
export const listUsersQuerySchema = Joi.object<ListUsersQuery>(paginationKeys);
