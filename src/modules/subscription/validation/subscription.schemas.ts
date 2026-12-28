import * as Joi from 'joi';
import { PageQuery, paginationKeys } from '../../../common/pagination';

export interface CancelSubscriptionInput {
  /** true (default): cancel at the end of the paid period. false: cancel immediately. */
  atPeriodEnd: boolean;
}

export const cancelSubscriptionSchema = Joi.object<CancelSubscriptionInput>({
  atPeriodEnd: Joi.boolean().default(true),
});

export interface ChangePlanInput {
  planId: string;
}

export const changePlanSchema = Joi.object<ChangePlanInput>({
  planId: Joi.string().uuid().required(),
});

export type ListSubscriptionsQuery = PageQuery;
export const listSubscriptionsQuerySchema =
  Joi.object<ListSubscriptionsQuery>(paginationKeys);
