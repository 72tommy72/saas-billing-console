import { api } from '../api/client';
import { useResource } from './use-resource';

/**
 * Which provider takes card payments here, and in which mode. Screens read it so they
 * can say "Paymob test mode" instead of claiming money moved.
 */
export function useProvider() {
  const { data } = useResource(api.paymentProvider);
  return data ?? null;
}

export function providerName(provider: { provider: 'stripe' | 'paymob' } | null) {
  return provider?.provider === 'paymob' ? 'Paymob' : 'Stripe';
}

/** Paymob has no customer portal; only Stripe does. */
export function hasPortal(provider: { provider: 'stripe' | 'paymob' } | null) {
  return provider?.provider !== 'paymob';
}

/** The mode chip: never let a test payment read as a live one. */
export function providerMode(
  provider: { mode?: 'test' | 'live' | 'unknown' } | null,
  demo: boolean,
) {
  if (demo) return 'Local simulator';
  if (!provider) return '';
  return provider.mode === 'live'
    ? 'Live mode'
    : provider.mode === 'test'
      ? 'Test mode'
      : 'Unverified mode';
}
