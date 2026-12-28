import * as Joi from 'joi';

/** `@Param(new JoiValidationPipe(idParam))` for routes with a single `:id`. */
export const idParamSchema = Joi.object<{ id: string }>({
  id: Joi.string().uuid().required(),
});
export const idParam = { param: idParamSchema };

/** ISO 4217 currency code, normalised to lowercase (Stripe convention). */
export const currencySchema = Joi.string()
  .trim()
  .lowercase()
  .pattern(/^[a-z]{3}$/)
  .messages({ 'string.pattern.base': 'currency must be a 3-letter ISO code' });

/** Amount in the currency's minor unit (e.g. cents). */
export const minorUnitAmountSchema = Joi.number()
  .integer()
  .min(0)
  .max(99_999_999);

/**
 * Format-validated email. Joi's built-in TLD allow-list is disabled: it is a static
 * snapshot that rejects valid addresses on newer or reserved TLDs.
 */
export const emailSchema = Joi.string()
  .trim()
  .lowercase()
  .email({ tlds: { allow: false } })
  .max(254);

/** bcrypt only uses the first 72 bytes of a password. */
export const passwordSchema = Joi.string()
  .min(8)
  .max(72)
  .pattern(/[A-Za-z]/, 'letter')
  .pattern(/\d/, 'digit')
  .messages({
    'string.pattern.name': 'password must contain at least one {#name}',
  });

/** Plan entitlements: flat map of feature keys to boolean / number / string values. */
export const featuresSchema = Joi.object()
  .pattern(
    Joi.string()
      .pattern(/^[A-Za-z][A-Za-z0-9_]{0,63}$/)
      .message('feature keys must be alphanumeric identifiers'),
    Joi.alternatives(
      Joi.boolean(),
      Joi.number().integer().min(0),
      Joi.string().max(256),
    ),
  )
  .max(50);
