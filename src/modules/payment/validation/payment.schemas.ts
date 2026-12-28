import { PaymentStatus } from '@prisma/client';
import * as Joi from 'joi';
import { PageQuery, paginationKeys } from '../../../common/pagination';

export interface ListPaymentsQuery extends PageQuery {
  status?: PaymentStatus;
}

export const listPaymentsQuerySchema = Joi.object<ListPaymentsQuery>({
  ...paginationKeys,
  status: Joi.string()
    .uppercase()
    .valid(...Object.values(PaymentStatus)),
});
