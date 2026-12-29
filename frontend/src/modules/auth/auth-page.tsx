import { useState } from 'react';
import type { FormEvent } from 'react';
import { api, ApiError } from '../../api/client';
import { errorText } from '../../components/use-resource';
import { LoginView } from './login.view';
import { RegisterView } from './register.view';
import { TwoStepSignInView } from './two-step-sign-in.view';
import { ForgotPasswordView } from './forgot-password.view';
import { ResetPasswordView } from './reset-password.view';
import { ConfirmEmailView } from './confirm-email.view';
import { ConfirmEmailChangeView } from './confirm-email-change.view';

function value(data: FormData, key: string) {
  return String(data.get(key) ?? '');
}
export function AuthPage({ route, demo }: { route: string; demo: boolean }) {
  const [showPassword, setShowPassword] = useState(false);
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);
  const [demoBusy, setDemoBusy] = useState(false);
  const [mfa, setMfa] = useState(false);
  const [recovery, setRecovery] = useState(false);
  const [digits, setDigits] = useState<string[]>(Array(6).fill(''));
  const [limited, setLimited] = useState(false);
  const [invalid, setInvalid] = useState(false);
  const token = new URLSearchParams(window.location.search).get('token') ?? '';
  const tokenIsMissing = !/^[A-Za-z0-9_-]{20,200}$/.test(token);
  const focus = (index: number) =>
    document.getElementById(`otp-${index}`)?.focus();
  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (busy) return;
    const data = new FormData(event.currentTarget);
    setBusy(true);
    setError('');
    setNotice('');
    try {
      if (route === '/verify-email') {
        await api.verifyEmail(token);
        setNotice('Email confirmed.');
      } else if (route === '/confirm-email-change') {
        const result = await api.confirmEmailChange(token);
        setNotice(`You now sign in with ${result.email}.`);
      } else if (route === '/forgot-password') {
        setNotice((await api.requestReset(value(data, 'email'))).message);
      } else if (route === '/reset-password') {
        if (value(data, 'password') !== value(data, 'confirmPassword'))
          throw new Error('The passwords do not match.');
        await api.reset(token, value(data, 'password'));
        setNotice('Password updated. Sign in with your new password.');
      } else if (mfa) {
        await api.mfa(recovery ? value(data, 'code') : digits.join(''));
        window.location.assign('/overview');
      } else if (route === '/signup') {
        const companyEmail = value(data, 'companyEmail');
        await api.register({
          companyName: value(data, 'companyName'),
          ...(companyEmail ? { companyEmail } : {}),
          name: value(data, 'name'),
          email: value(data, 'email'),
          password: value(data, 'password'),
        });
        window.location.assign('/plans');
      } else {
        const reply = await api.login({
          email: value(data, 'email'),
          password: value(data, 'password'),
          remember: data.has('remember'),
        });
        if (reply.mfaRequired) setMfa(true);
        else window.location.assign('/overview');
      }
    } catch (err) {
      setError(errorText(err));
      if (err instanceof ApiError) {
        if (err.body.code === 'INVALID_OR_EXPIRED_TOKEN') setInvalid(true);
        if (mfa && err.status === 429) setLimited(true);
      }
    } finally {
      setBusy(false);
    }
  };
  // One-click demo access: the portfolio reviewer should never have to type credentials.
  const demoLogin = async () => {
    if (demoBusy) return;
    setDemoBusy(true);
    setError('');
    try {
      const reply = await api.login({
        email: 'ops@nilecloud.demo',
        password: 'SaasDemo12345',
        remember: true,
      });
      if (reply.mfaRequired) setMfa(true);
      else window.location.assign('/overview');
    } catch (err) {
      setError(errorText(err));
    } finally {
      setDemoBusy(false);
    }
  };
  const common = {
    submit,
    error,
    showPassword,
    togglePassword: () => setShowPassword((v) => !v),
    busy,
    demo,
    demoLogin,
    demoBusy,
  };
  if (route === '/signup')
    return (
      <RegisterView {...common} password={password} setPassword={setPassword} />
    );
  if (route === '/confirm-email-change')
    return (
      <ConfirmEmailChangeView
        submit={submit}
        busy={busy}
        invalid={invalid}
        notice={notice}
        error={error}
      />
    );
  if (route === '/login' && !mfa)
    return <LoginView {...common} clearError={() => setError('')} />;
  if (mfa)
    return (
      <TwoStepSignInView
        submit={submit}
        error={error}
        busy={busy}
        recovery={recovery}
        toggleRecovery={() => {
          setError('');
          setRecovery((v) => !v);
        }}
        limited={limited}
        digits={digits}
        setDigit={(index, text) => {
          setDigits((v) =>
            v.map((d, i) =>
              i === index ? text.replace(/[^0-9]/g, '').slice(-1) : d,
            ),
          );
          if (/\d/.test(text) && index < 5) focus(index + 1);
        }}
        paste={(text) => {
          const value = text.replace(/[^0-9]/g, '').slice(0, 6);
          setDigits(Array.from({ length: 6 }, (_, i) => value[i] ?? ''));
          focus(Math.min(value.length, 5));
        }}
        previous={(index) => {
          if (index > 0) focus(index - 1);
        }}
      />
    );
  if (route === '/verify-email')
    return (
      <ConfirmEmailView
        submit={submit}
        error={error}
        busy={busy}
        notice={notice}
        invalid={invalid || tokenIsMissing}
      />
    );
  if (route === '/reset-password')
    return (
      <ResetPasswordView
        {...common}
        password={password}
        setPassword={setPassword}
        notice={notice}
        invalid={invalid || tokenIsMissing}
      />
    );
  return (
    <ForgotPasswordView
      {...common}
      notice={notice}
      again={() => {
        setNotice('');
        setError('');
      }}
    />
  );
}
