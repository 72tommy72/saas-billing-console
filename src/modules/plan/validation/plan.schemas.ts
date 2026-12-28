import { BillingInterval } from '@prisma/client';
import * as Joi from 'joi';
import {
  currencySchema,
  featuresSchema,
  minorUnitAmountSchema,
} from '../../../common/validation';
import type { Features } from '../../entitlements/entitlements.service';

const intervalSchema = Joi.string()
  .uppercase()
  .valid(...Object.values(BillingInterval));

export interface CreatePlanInput {
  name: string;
  description?: string | null;
  unitAmount: number;
  currency: string;
  interval: BillingInterval;
  trialDays?: number | null;
  features: Features;
}

export const createPlanSchema = Joi.object<CreatePlanInput>({
  name: Joi.string().trim().min(2).max(100).required(),
  description: Joi.string().trim().max(500).allow(null),
  unitAmount: minorUnitAmountSchema.required(),
  currency: currencySchema.default('usd'),
  interval: intervalSchema.default(BillingInterval.MONTH),
  trialDays: Joi.number().integer().min(1).max(730).allow(null),
  features: featuresSchema.default({}),
});

export interface UpdatePlanInput {
  name?: string;
  description?: string | null;
  unitAmount?: number;
  currency?: string;
  interval?: BillingInterval;
  trialDays?: number | null;
  features?: Features;
  isActive?: boolean;
}

export const updatePlanSchema = Joi.object<UpdatePlanInput>({
  name: Joi.string().trim().min(2).max(100),
  description: Joi.string().trim().max(500).allow(null),
  unitAmount: minorUnitAmountSchema,
  currency: currencySchema,
  interval: intervalSchema,
  trialDays: Joi.number().integer().min(1).max(730).allow(null),
  features: featuresSchema,
  isActive: Joi.boolean(),
}).min(1);

export interface ListPlansQuery {
  includeInactive: boolean;
}

export const listPlansQuerySchema = Joi.object<ListPlansQuery>({
  includeInactive: Joi.boolean().default(false),
});
