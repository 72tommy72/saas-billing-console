import { InvoiceStatus } from '@prisma/client';
import * as Joi from 'joi';
import { PageQuery, paginationKeys } from '../../../common/pagination';

export interface CreateCheckoutInput {
  planId: string;
}

/**
 * Redirect URLs are built on the server from FRONTEND_URL; clients cannot supply
 * them (prevents open redirects through the payment flow).
 */
export const createCheckoutSchema = Joi.object<CreateCheckoutInput>({
  planId: Joi.string().uuid().required(),
});

export interface ListInvoicesQuery extends PageQuery {
  status?: InvoiceStatus;
}

export const listInvoicesQuerySchema = Joi.object<ListInvoicesQuery>({
  ...paginationKeys,
  status: Joi.string()
    .uppercase()
    .valid(...Object.values(InvoiceStatus)),
});

export interface CheckoutSessionParams {
  id: string;
}
/**
 * Stripe session ids start with `cs_`; a Paymob checkout is identified by our own
 * `sbp1.` correlation id, which is base64url.
 */
export const checkoutSessionParamsSchema = Joi.object<CheckoutSessionParams>({
  id: Joi.string()
    .pattern(/^[A-Za-z0-9._~-]{5,400}$/)
    .required(),
});
