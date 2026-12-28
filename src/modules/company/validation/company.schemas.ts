import * as Joi from 'joi';
import { emailSchema } from '../../../common/validation';

export interface UpdateCompanyInput {
  name?: string;
  email?: string;
  phone?: string | null;
  address?: string | null;
}

export const updateCompanySchema = Joi.object<UpdateCompanyInput>({
  name: Joi.string().trim().min(2).max(100),
  email: emailSchema,
  phone: Joi.string()
    .trim()
    .max(32)
    .pattern(/^[+\d][\d\s().-]*$/)
    .allow(null)
    .messages({ 'string.pattern.base': 'phone must be a valid phone number' }),
  address: Joi.string().trim().max(500).allow(null),
}).min(1);
