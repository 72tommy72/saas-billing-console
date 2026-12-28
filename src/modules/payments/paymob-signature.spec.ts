import {
  hmacConcatenation,
  transactionHmac,
  verifyTransactionHmac,
} from './paymob-signature';

/** The sample transaction from Paymob's HMAC documentation. */
const documented = {
  amount_cents: 100,
  created_at: '2020-03-25T18:39:44.719228',
  currency: 'EGP',
  error_occured: false,
  has_parent_transaction: false,
  id: 2556706,
  integration_id: 6741,
  is_3d_secure: true,
  is_auth: false,
  is_capture: false,
  is_refunded: false,
  is_standalone_payment: true,
  is_voided: false,
  order: { id: 4778239 },
  owner: 4705,
  pending: false,
  source_data: { pan: 2346, sub_type: 'MasterCard', type: 'card' },
  success: true,
};

const SECRET = 'test-hmac-secret';

describe('Paymob callback HMAC', () => {
  it('concatenates the documented fields in the documented order', () => {
    expect(hmacConcatenation(documented)).toBe(
      '1002020-03-25T18:39:44.719228EGPfalsefalse25567066741truefalsefalsefalsetruefalse47782394705false2346MasterCardcardtrue',
    );
  });

  it('accepts the signature Paymob would send for this payload', () => {
    const hmac = transactionHmac(documented, SECRET);
    expect(verifyTransactionHmac(documented, hmac, SECRET)).toBe(true);
    expect(verifyTransactionHmac(documented, hmac.toUpperCase(), SECRET)).toBe(
      true,
    );
  });

  it('rejects a payload whose amount was changed after signing', () => {
    const hmac = transactionHmac(documented, SECRET);
    expect(
      verifyTransactionHmac({ ...documented, amount_cents: 1 }, hmac, SECRET),
    ).toBe(false);
  });

  it('rejects a signature made with a different secret', () => {
    const hmac = transactionHmac(documented, 'someone-elses-secret');
    expect(verifyTransactionHmac(documented, hmac, SECRET)).toBe(false);
  });

  it('treats a missing, empty or malformed signature as a mismatch', () => {
    expect(verifyTransactionHmac(documented, undefined, SECRET)).toBe(false);
    expect(verifyTransactionHmac(documented, '', SECRET)).toBe(false);
    expect(verifyTransactionHmac(documented, 'abc', SECRET)).toBe(false);
  });

  it('does not throw when the payload is missing nested fields', () => {
    const hmac = transactionHmac({ id: 1, success: true }, SECRET);
    expect(verifyTransactionHmac({ id: 1, success: true }, hmac, SECRET)).toBe(
      true,
    );
    // Missing fields contribute an empty string, so the order still lines up.
    expect(hmacConcatenation({ id: 1, success: true })).toBe('1true');
  });
});
