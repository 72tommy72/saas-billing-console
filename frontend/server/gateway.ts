import { randomBytes } from 'node:crypto';
import { resolve } from 'node:path';
import express from 'express';
import type { Request, Response } from 'express';
import type { LoginReply, TokenPair } from '../src/api/contracts';

const web = express();
const origin = new URL(process.env.CONSOLE_ORIGIN ?? 'http://localhost:5173');
const api = new URL(process.env.API_ORIGIN ?? 'http://127.0.0.1:3000');
const demo = process.env.BILLING_SIMULATOR === 'true';
const secure = origin.protocol === 'https:';
if (!secure && !['localhost', '127.0.0.1'].includes(origin.hostname))
  throw new Error('Set an HTTPS CONSOLE_ORIGIN outside localhost.');
const sid = secure ? '__Host-billing_session' : 'billing_session';
const challengeCookie = secure ? '__Host-billing_mfa' : 'billing_mfa';
const cookie = { httpOnly: true, secure, sameSite: 'lax', path: '/' } as const;
interface Session extends TokenPair {
  accessUntil: number;
  refreshUntil: number;
  refreshInFlight?: Promise<boolean>;
}
const sessions = new Map<string, Session>();
const challenges = new Map<
  string,
  { token: string; until: number; remember: boolean }
>();
function cookieValue(req: Request, key: string) {
  return (
    req.headers.cookie
      ?.split(';')
      .map((v) => v.trim())
      .find((v) => v.startsWith(`${key}=`))
      ?.slice(key.length + 1) ?? ''
  );
}
function update(session: Session, pair: TokenPair) {
  Object.assign(session, pair, {
    accessUntil: Date.now() + pair.expiresIn * 1000,
    refreshUntil: Date.parse(pair.refreshTokenExpiresAt),
  });
}
function setSession(
  req: Request,
  res: Response,
  pair: TokenPair,
  remember: boolean,
) {
  sessions.delete(cookieValue(req, sid));
  const id = randomBytes(32).toString('hex');
  const session: Session = { ...pair, accessUntil: 0, refreshUntil: 0 };
  update(session, pair);
  sessions.set(id, session);
  res.cookie(sid, id, {
    ...cookie,
    ...(remember
      ? { maxAge: Math.max(0, session.refreshUntil - Date.now()) }
      : {}),
  });
}
setInterval(() => {
  for (const [k, v] of sessions)
    if (v.refreshUntil <= Date.now()) sessions.delete(k);
  for (const [k, v] of challenges)
    if (v.until <= Date.now()) challenges.delete(k);
}, 60_000).unref();
function upstream(
  path: string,
  method: string,
  body?: unknown,
  token?: string,
) {
  return fetch(new URL(path, api), {
    method,
    signal: AbortSignal.timeout(75_000),
    headers: {
      ...(body === undefined ? {} : { 'content-type': 'application/json' }),
      ...(token ? { authorization: `Bearer ${token}` } : {}),
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
}
function toApi(path: string, method: string, body?: unknown, token?: string) {
  return upstream(`/api/v1${path}`, method, body, token);
}
async function refresh(session: Session): Promise<boolean> {
  if (session.refreshUntil <= Date.now()) return false;
  if (!session.refreshInFlight)
    session.refreshInFlight = (async () => {
      const res = await toApi('/auth/refresh', 'POST', {
        refreshToken: session.refreshToken,
      });
      if (!res.ok) return false;
      update(session, (await res.json()) as TokenPair);
      return true;
    })().finally(() => {
      delete session.refreshInFlight;
    });
  return session.refreshInFlight;
}
async function relay(reply: globalThis.Response, res: Response) {
  const type = reply.headers.get('content-type');
  if (type) res.set('content-type', type);
  if (type === 'application/pdf') {
    const disposition = reply.headers.get('content-disposition');
    if (disposition) res.set('content-disposition', disposition);
  }
  if (reply.status === 204) {
    res.status(204).end();
    return;
  }
  res.status(reply.status).send(Buffer.from(await reply.arrayBuffer()));
}
/** Every route the console may call. The browser never holds an API token. */
const allow: { method: string; pattern: RegExp }[] = [
  { method: 'GET', pattern: /^\/auth\/me$/ },
  { method: 'PATCH', pattern: /^\/auth\/me$/ },
  { method: 'GET', pattern: /^\/entitlements$/ },
  { method: 'GET', pattern: /^\/subscriptions\/current$/ },
  { method: 'GET', pattern: /^\/payments(?:\/[a-zA-Z0-9-]+)?$/ },
  { method: 'GET', pattern: /^\/billing\/invoices(?:\/[a-zA-Z0-9-]+)?$/ },
  { method: 'GET', pattern: /^\/billing\/payment-provider$/ },
  // Checkout ids are Stripe session ids (cs_...) or this API's own Paymob
  // reference (sbp1.<base64url>), which is what Paymob redirects back with.
  {
    method: 'GET',
    pattern: /^\/billing\/checkout\/(?:cs_[A-Za-z0-9_]+|sbp1\.[A-Za-z0-9_-]+)$/,
  },
  { method: 'GET', pattern: /^\/plans$/ },
  { method: 'GET', pattern: /^\/plans\/[a-zA-Z0-9-]+$/ },
  { method: 'GET', pattern: /^\/users(?:\/[a-zA-Z0-9-]+)?$/ },
  { method: 'PATCH', pattern: /^\/users\/[a-zA-Z0-9-]+$/ },
  { method: 'DELETE', pattern: /^\/users\/[a-zA-Z0-9-]+(?:\/mfa)?$/ },
  { method: 'GET', pattern: /^\/invitations$/ },
  { method: 'POST', pattern: /^\/invitations$/ },
  { method: 'POST', pattern: /^\/invitations\/[a-zA-Z0-9-]+\/resend$/ },
  { method: 'DELETE', pattern: /^\/invitations\/[a-zA-Z0-9-]+$/ },
  { method: 'GET', pattern: /^\/audit-logs$/ },
  { method: 'GET', pattern: /^\/company$/ },
  { method: 'PATCH', pattern: /^\/company$/ },
  { method: 'POST', pattern: /^\/auth\/change-password$/ },
  { method: 'POST', pattern: /^\/auth\/change-email$/ },
  {
    method: 'POST',
    pattern: /^\/auth\/mfa\/(?:setup|enable|disable|recovery-codes)$/,
  },
  { method: 'POST', pattern: /^\/auth\/logout-others$/ },
  { method: 'GET', pattern: /^\/admin\/metrics$/ },
  { method: 'GET', pattern: /^\/admin\/companies$/ },
  {
    method: 'POST',
    pattern: /^\/admin\/companies\/[a-zA-Z0-9-]+\/(?:deactivate|reactivate)$/,
  },
  { method: 'GET', pattern: /^\/admin\/webhook-events(?:\/[a-zA-Z0-9-]+)?$/ },
  {
    method: 'POST',
    pattern: /^\/admin\/webhook-events\/[a-zA-Z0-9-]+\/retry$/,
  },
  { method: 'GET', pattern: /^\/admin\/audit-logs$/ },
  { method: 'POST', pattern: /^\/admin\/reconciliation\/run$/ },
  { method: 'POST', pattern: /^\/plans$/ },
  { method: 'PATCH', pattern: /^\/plans\/[a-zA-Z0-9-]+$/ },
  { method: 'DELETE', pattern: /^\/plans\/[a-zA-Z0-9-]+$/ },
  { method: 'POST', pattern: /^\/billing\/portal$/ },
  { method: 'POST', pattern: /^\/billing\/checkout$/ },
  {
    method: 'POST',
    pattern: /^\/subscriptions\/current\/(?:cancel|resume|change-plan)$/,
  },
  { method: 'POST', pattern: /^\/auth\/resend-verification$/ },
];
function allowed(method: string, path: string) {
  return allow.some(
    (rule) => rule.method === method && rule.pattern.test(path),
  );
}
const publicWrites = new Set([
  '/auth/verify-email',
  '/auth/forgot-password',
  '/auth/reset-password',
  '/auth/confirm-email-change',
]);
/** Public reads that still need a JSON body (invitation link preview). */
const publicPosts = new Set(['/invitations/preview']);
web.disable('x-powered-by');
web.use((_req, res, next) => {
  res.set({
    'X-Content-Type-Options': 'nosniff',
    'Referrer-Policy': 'same-origin',
    'X-Frame-Options': 'DENY',
    'Content-Security-Policy':
      "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; font-src 'self'; img-src 'self' data:; connect-src 'self'; base-uri 'self'; frame-ancestors 'none'; form-action 'self'",
  });
  next();
});
web.use('/console-api', express.json({ limit: '32kb' }));
web.use('/console-api', async (req, res) => {
  res.set('Cache-Control', 'no-store');
  try {
    const path = req.path;
    if (
      req.method !== 'GET' &&
      (req.get('origin') !== origin.origin || !req.is('application/json'))
    ) {
      res
        .status(403)
        .json({ message: 'This request must come from Billing Console.' });
      return;
    }
    if (req.method === 'GET' && path === '/config') {
      res.json({ simulated: demo });
      return;
    }
    const sessionId = cookieValue(req, sid);
    if (req.method === 'GET' && path === '/plans' && !sessions.has(sessionId)) {
      await relay(await toApi('/plans', 'GET'), res);
      return;
    }
    if (req.method === 'POST' && publicWrites.has(path)) {
      await relay(await toApi(path, 'POST', req.body), res);
      return;
    }
    if (req.method === 'POST' && publicPosts.has(path)) {
      await relay(await toApi(path, 'POST', req.body), res);
      return;
    }
    if (req.method === 'POST' && path === '/invitations/accept') {
      // Accepting an invitation signs the new member in on this device.
      const reply = await toApi(path, 'POST', req.body);
      if (!reply.ok) {
        await relay(reply, res);
        return;
      }
      const data = (await reply.json()) as TokenPair & { user: unknown };
      setSession(req, res, data, false);
      res.status(reply.status).json({ user: data.user });
      return;
    }
    if (
      req.method === 'POST' &&
      ['/auth/login', '/auth/register', '/auth/login/mfa'].includes(path)
    ) {
      const challengeId = cookieValue(req, challengeCookie);
      const { remember: rememberInput, ...fields } = req.body ?? {};
      let body = fields;
      let remember = rememberInput === true;
      if (path === '/auth/login/mfa') {
        const stored = challenges.get(challengeId);
        if (!stored || stored.until <= Date.now()) {
          res.status(401).json({
            message: 'That sign-in challenge expired. Sign in again.',
          });
          return;
        }
        body = { code: fields.code, mfaToken: stored.token };
        remember = stored.remember;
      }
      const reply = await toApi(path, 'POST', body);
      if (!reply.ok) {
        await relay(reply, res);
        return;
      }
      const data = (await reply.json()) as LoginReply;
      challenges.delete(challengeId);
      if ('mfaRequired' in data) {
        const key = randomBytes(32).toString('hex');
        challenges.set(key, {
          token: data.mfaToken,
          until: Date.now() + data.expiresIn * 1000,
          remember,
        });
        res
          .cookie(challengeCookie, key, {
            ...cookie,
            maxAge: data.expiresIn * 1000,
          })
          .json({ mfaRequired: true });
      } else {
        res.clearCookie(challengeCookie, cookie);
        setSession(req, res, data, remember);
        res.status(reply.status).json({ user: data.user });
      }
      return;
    }
    const id = cookieValue(req, sid);
    const session = sessions.get(id);
    if (path === '/auth/logout' && req.method === 'POST') {
      sessions.delete(id);
      res.clearCookie(sid, cookie);
      if (session) {
        try {
          if (session.refreshInFlight) await session.refreshInFlight;
          if (session.accessUntil > Date.now() || (await refresh(session)))
            await toApi(
              path,
              'POST',
              { refreshToken: session.refreshToken },
              session.accessToken,
            );
        } catch {
          /* local session has already ended */
        }
      }
      res.status(204).end();
      return;
    }
    const demoPath =
      demo &&
      ((req.method === 'POST' &&
        /^\/demo\/complete\/cs_[a-zA-Z0-9_]+$/.test(path)) ||
        (req.method === 'GET' &&
          /^\/demo\/invoice\/[a-zA-Z0-9-]+\.pdf$/.test(path)));
    if (!demoPath && !allowed(req.method, path)) {
      res.status(404).json({
        message: 'This route is not available in the customer console.',
      });
      return;
    }
    if (
      !session ||
      (session.accessUntil <= Date.now() + 5000 && !(await refresh(session)))
    ) {
      sessions.delete(id);
      res.clearCookie(sid, cookie);
      res.status(401).json({ message: 'Sign in to continue.' });
      return;
    }
    if (req.method === 'POST' && path === '/auth/mfa/enable') {
      // Enabling 2FA revokes every session and issues a fresh token pair for this one.
      const reply = await toApi(path, 'POST', req.body, session.accessToken);
      if (!reply.ok) {
        await relay(reply, res);
        return;
      }
      const data = (await reply.json()) as TokenPair & {
        recoveryCodes: string[];
      };
      update(session, data);
      res.status(200).json({ recoveryCodes: data.recoveryCodes });
      return;
    }
    if (req.method === 'POST' && path === '/auth/logout-others') {
      // The session's refresh token stays on the server; the API needs it to keep
      // this device signed in while revoking every other session.
      const reply = await toApi(
        path,
        'POST',
        { refreshToken: session.refreshToken },
        session.accessToken,
      );
      if (!reply.ok) {
        await relay(reply, res);
        return;
      }
      update(session, (await reply.json()) as TokenPair);
      res.status(200).json({ rotated: true });
      return;
    }
    const target = new URL(req.url, 'http://gateway.invalid');
    const body = req.method === 'GET' ? undefined : req.body;
    const call = () =>
      demoPath
        ? upstream(
            `/api/v1${target.pathname}`,
            req.method,
            body,
            session.accessToken,
          )
        : toApi(
            `${target.pathname}${target.search}`,
            req.method,
            body,
            session.accessToken,
          );
    const originalToken = session.accessToken;
    let result = await call();
    if (
      result.status === 401 &&
      (session.accessToken !== originalToken || (await refresh(session)))
    )
      result = await call();
    await relay(result, res);
  } catch {
    if (!res.headersSent)
      res.status(503).json({
        message: 'Billing Console could not reach the API. Try again.',
      });
  }
});
const dist = resolve(process.cwd(), 'dist');
web.use(express.static(dist, { index: false }));
web.get('/{*path}', (_req, res) => {
  res.sendFile(resolve(dist, 'index.html'));
});
web.listen(
  Number(process.env.CONSOLE_PORT ?? 5173),
  process.env.CONSOLE_HOST ?? '127.0.0.1',
  () => {
    console.log(`Billing Console ready at ${origin.origin}`);
  },
);
