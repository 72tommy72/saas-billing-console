// Layout and utility classes follow the supplied Stitch Team screen.
import { useState } from 'react';
import type { FormEvent } from 'react';
import type {
  Entitlements,
  Invitation,
  InvitationFilter,
  Member,
  Role,
} from '../../api/contracts';
import { BillingDialog } from '../billing/billing-dialog';
import { RecordCards } from '../../components/record-cards';
import { WorkspaceShell } from '../../components/workspace-shell';
import type { WorkspaceViewProps } from '../../components/workspace';
import { date } from '../billing/format';

interface Props extends WorkspaceViewProps {
  members: Member[];
  totalMembers: number;
  invitations: Record<InvitationFilter, Invitation[]>;
  entitlements: Entitlements | null;
  search: string;
  setSearch: (value: string) => void;
  notice: string;
  actionError: string;
  dismissNotice: () => void;
  busyId: string;
  invite: (input: {
    email: string;
    name?: string;
    role: Role;
  }) => Promise<string>;
  resend: (invitation: Invitation) => void;
  revoke: (invitation: Invitation) => void;
  removeMember: (member: Member) => void;
  resetMfa: (member: Member) => void;
  setRole: (member: Member, role: Role) => void;
  exportCsv: () => void;
}
const tabs: { key: InvitationFilter; label: string }[] = [
  { key: 'pending', label: 'Pending' },
  { key: 'expired', label: 'Expired' },
  { key: 'accepted', label: 'Accepted' },
];
function initials(member: { name: string | null; email: string }) {
  const source = member.name?.trim() || member.email;
  return source
    .split(/[\s@._-]+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? '')
    .join('');
}
function roleChip(role: Role) {
  return role === 'ADMIN'
    ? 'bg-primary-fixed text-on-primary-fixed-variant'
    : 'bg-surface-container text-on-surface-variant';
}
function expiry(invitation: Invitation) {
  if (invitation.status === 'ACCEPTED')
    return `Accepted ${date(invitation.acceptedAt)}`;
  if (invitation.status === 'REVOKED') return 'Revoked';
  if (invitation.status === 'EXPIRED')
    return `Link expired ${date(invitation.expiresAt)}`;
  const days = Math.ceil(
    (Date.parse(invitation.expiresAt) - Date.now()) / 86_400_000,
  );
  return days > 1 ? `Expires in ${days} days` : 'Expires today';
}
export function TeamView(p: Props) {
  const [inviteOpen, setInviteOpen] = useState(false);
  const [email, setEmail] = useState('');
  const [name, setName] = useState('');
  const [role, setRole] = useState<Role>('USER');
  const [inviteError, setInviteError] = useState('');
  const [invitePending, setInvitePending] = useState(false);
  const [inviteBusy, setInviteBusy] = useState(false);
  const [tab, setTab] = useState<InvitationFilter>('pending');
  const [confirming, setConfirming] = useState<
    | { kind: 'remove' | 'mfa'; member: Member }
    | { kind: 'revoke'; invitation: Invitation }
    | null
  >(null);
  const [roleTarget, setRoleTarget] = useState<Member | null>(null);

  const usage = p.entitlements?.usage;
  const cap = p.entitlements?.limits.maxUsers ?? null;
  const users = usage?.users ?? p.totalMembers;
  const pending = usage?.pendingInvitations ?? p.invitations.pending.length;
  const used = users + pending;
  const available = cap === null ? null : Math.max(0, cap - used);
  const percent = cap ? Math.min(100, Math.round((used / cap) * 100)) : null;
  const planName = p.entitlements?.plan?.name ?? 'current';
  const atCapacity = available === 0;

  const openInvite = () => {
    setEmail('');
    setName('');
    setRole('USER');
    setInviteError('');
    setInvitePending(false);
    setInviteOpen(true);
  };
  async function submitInvite(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (inviteBusy) return;
    setInviteBusy(true);
    setInviteError('');
    setInvitePending(false);
    const result = await p.invite({
      email: email.trim(),
      ...(name.trim() ? { name: name.trim() } : {}),
      role,
    });
    setInviteBusy(false);
    if (result === '') {
      setInviteOpen(false);
      return;
    }
    if (result === 'pending') {
      setInvitePending(true);
      setInviteError('This person already has an active pending invitation.');
      return;
    }
    if (result === 'seats') {
      setInviteError(
        `Your plan allows up to ${cap ?? 0} users. Revoke a pending invitation or upgrade to invite more.`,
      );
      return;
    }
    setInviteError(result);
  }

  const memberActions = (member: Member) => (
    <>
      <button
        type="button"
        className="px-space-sm py-1 rounded-lg font-caption-medium text-caption-medium text-primary hover:bg-surface-container transition-colors"
        onClick={() => setRoleTarget(member)}
      >
        Edit
      </button>
      {member.mfaEnabledAt && member.id !== p.me.id && (
        <button
          type="button"
          className="px-space-sm py-1 rounded-lg font-caption-medium text-caption-medium text-secondary hover:bg-surface-container transition-colors"
          onClick={() => setConfirming({ kind: 'mfa', member })}
        >
          Reset 2FA
        </button>
      )}
      {member.id !== p.me.id && (
        <button
          type="button"
          aria-label={`Remove ${member.name ?? member.email}`}
          className="w-7 h-7 rounded-lg text-secondary hover:bg-error-container hover:text-error transition-colors"
          onClick={() => setConfirming({ kind: 'remove', member })}
        >
          <span className="material-symbols-outlined text-[18px]">delete</span>
        </button>
      )}
    </>
  );

  return (
    <WorkspaceShell {...p} active="team">
      <div className="max-w-7xl mx-auto px-space-lg py-space-lg flex flex-col gap-space-lg">
        <div className="flex flex-col gap-space-md lg:flex-row lg:items-end lg:justify-between">
          <div>
            <nav className="flex items-center gap-space-xs font-caption text-caption text-on-surface-variant uppercase tracking-wider">
              <span>{'Organization settings'}</span>
              <span className="material-symbols-outlined text-[14px]">
                {'chevron_right'}
              </span>
              <span className="text-primary normal-case tracking-normal">
                {'Team Management'}
              </span>
            </nav>
            <h1 className="font-page-title text-page-title text-on-surface mt-space-xs">
              {'Team'}
            </h1>
            <p className="font-body-dense text-body-dense text-on-surface-variant">
              {
                'Manage your workspace members, permission tiers, and pending user invitations'
              }
            </p>
          </div>
          <div className="flex flex-col sm:flex-row gap-space-sm sm:items-center">
            <label className="flex items-center gap-space-xs px-space-sm py-space-sm rounded-lg bg-surface-container-lowest border border-surface-container-highest">
              <span className="material-symbols-outlined text-secondary text-[18px]">
                {'search'}
              </span>
              <input
                className="bg-transparent outline-none font-body-dense text-body-dense w-full sm:w-56"
                placeholder="Filter by name or email..."
                aria-label="Filter by name or email"
                value={p.search}
                onChange={(event) => p.setSearch(event.target.value)}
              />
            </label>
            <button
              type="button"
              className="inline-flex items-center justify-center gap-space-xs h-10 px-space-lg rounded-lg bg-primary text-on-primary font-body-medium text-body-medium shadow-sm disabled:opacity-50"
              onClick={openInvite}
              disabled={atCapacity}
              title={atCapacity ? 'Your plan has no free seats' : undefined}
            >
              <span className="material-symbols-outlined text-[18px]">
                {'person_add'}
              </span>
              {'Invite member'}
            </button>
          </div>
        </div>
        {p.notice && (
          <div
            role="status"
            className="flex items-center justify-between gap-space-sm rounded-lg bg-emerald-50 text-emerald-800 px-space-md py-space-sm font-body-dense text-body-dense"
          >
            <span>{p.notice}</span>
            <button
              type="button"
              className="font-caption-medium text-caption-medium underline"
              onClick={p.dismissNotice}
            >
              {'Dismiss'}
            </button>
          </div>
        )}
        {p.actionError && (
          <div
            role="alert"
            className="flex items-center justify-between gap-space-sm rounded-lg bg-error-container text-on-error-container px-space-md py-space-sm font-body-dense text-body-dense"
          >
            <span>{p.actionError}</span>
            <button
              type="button"
              className="font-caption-medium text-caption-medium underline"
              onClick={p.dismissNotice}
            >
              {'Dismiss'}
            </button>
          </div>
        )}

        <section className="bg-surface-container-lowest rounded-xl shadow-sm p-space-lg flex flex-col gap-space-md">
          <div className="flex flex-col gap-space-sm lg:flex-row lg:items-center lg:justify-between">
            <div className="flex items-start gap-space-sm">
              <div className="w-10 h-10 rounded-lg bg-secondary-container text-primary flex items-center justify-center shrink-0">
                <span className="material-symbols-outlined text-[22px]">
                  {'group'}
                </span>
              </div>
              <div>
                <p className="font-section-title text-section-title text-on-surface">
                  {cap === null
                    ? `${used} seats used on the ${planName} plan`
                    : `${used} of ${cap} seats used on the ${planName} plan`}
                </p>
                <p className="font-caption text-caption text-on-surface-variant">
                  {available === null
                    ? 'This plan has no seat limit.'
                    : `${available} unassigned ${available === 1 ? 'seat' : 'seats'} available for new team invites`}
                  {' · '}
                  {`${pending} held by pending invitations`}
                </p>
              </div>
            </div>
            <a
              className="inline-flex items-center gap-1 font-body-medium text-body-medium text-primary hover:underline"
              href="/subscription"
            >
              {'Upgrade for more seats'}
              <span className="material-symbols-outlined text-[18px]">
                {'arrow_forward'}
              </span>
            </a>
          </div>
          <div className="flex flex-col gap-space-xs">
            <div
              className="h-2 w-full rounded-full bg-surface-container overflow-hidden flex"
              role="img"
              aria-label={`${used} of ${cap ?? 'unlimited'} seats allocated`}
            >
              <span
                className="h-full bg-primary"
                style={{ width: `${cap ? (users / cap) * 100 : 100}%` }}
              />
              <span
                className="h-full bg-primary-fixed-dim"
                style={{ width: `${cap ? (pending / cap) * 100 : 0}%` }}
              />
            </div>
            <div className="flex flex-wrap items-center justify-between gap-space-sm font-caption text-caption text-on-surface-variant">
              <span className="flex flex-wrap items-center gap-space-md">
                <span className="inline-flex items-center gap-1">
                  <span className="w-2 h-2 rounded-full bg-primary" />
                  {`${users} Active members`}
                </span>
                <span className="inline-flex items-center gap-1">
                  <span className="w-2 h-2 rounded-full bg-primary-fixed-dim" />
                  {`${pending} ${pending === 1 ? 'Pending invitation' : 'Pending invitations'}`}
                </span>
                <span className="inline-flex items-center gap-1">
                  <span className="w-2 h-2 rounded-full bg-surface-container-highest" />
                  {available === null
                    ? 'No limit'
                    : `${available} ${available === 1 ? 'seat available' : 'seats available'}`}
                </span>
              </span>
              <span>{percent === null ? '' : `${percent}% Allocated`}</span>
            </div>
          </div>
          {atCapacity && (
            <div className="rounded-lg bg-secondary-container/60 p-space-md flex flex-col gap-space-sm sm:flex-row sm:items-center sm:justify-between">
              <div>
                <p className="font-body-medium text-body-medium text-on-surface inline-flex items-center gap-space-xs">
                  <span className="material-symbols-outlined text-[18px] text-primary">
                    {'bolt'}
                  </span>
                  {"You've reached your plan's seat limit."}
                </p>
                <p className="font-caption text-caption text-on-surface-variant">
                  {`${cap} of ${cap} seats used · No additional seats available. Revoke a pending invitation or upgrade to invite more.`}
                </p>
              </div>
              <a
                className="inline-flex items-center justify-center h-9 px-space-md rounded-lg bg-primary text-on-primary font-body-medium text-body-medium"
                href="/subscription"
              >
                {'Upgrade plan'}
              </a>
            </div>
          )}
        </section>

        <section className="bg-surface-container-lowest rounded-xl shadow-sm overflow-hidden">
          <div className="p-space-lg flex items-center justify-between gap-space-sm">
            <div className="flex items-center gap-space-sm">
              <h2 className="font-section-title text-section-title text-on-surface">
                {'Workspace Members'}
              </h2>
              <span className="px-space-sm py-0.5 rounded-full bg-surface-container font-caption-medium text-caption-medium text-on-surface-variant">
                {p.totalMembers}
              </span>
            </div>
            <button
              type="button"
              className="inline-flex items-center gap-space-xs h-9 px-space-md rounded-lg bg-surface-container-low text-on-surface font-body-medium text-body-medium hover:bg-surface-container transition-colors"
              onClick={p.exportCsv}
            >
              <span className="material-symbols-outlined text-[18px]">
                {'download'}
              </span>
              {'Export CSV'}
            </button>
          </div>
          <div className="hidden md:block overflow-x-auto">
            <table className="w-full text-left font-body-dense text-body-dense">
              <thead>
                <tr className="bg-surface-container-low text-on-surface-variant font-table-header text-table-header uppercase">
                  <th className="py-space-sm px-space-lg">{'Member'}</th>
                  <th className="py-space-sm px-space-md">{'Email address'}</th>
                  <th className="py-space-sm px-space-md">{'Role'}</th>
                  <th className="py-space-sm px-space-md">{'2FA status'}</th>
                  <th className="py-space-sm px-space-md">{'Joined date'}</th>
                  <th className="py-space-sm px-space-lg text-right">
                    {'Actions'}
                  </th>
                </tr>
              </thead>
              <tbody>
                {p.members.map((member) => (
                  <tr
                    key={member.id}
                    className="border-t border-surface-container-highest/60"
                  >
                    <td className="py-space-md px-space-lg">
                      <div className="flex items-center gap-space-sm">
                        <span className="w-8 h-8 rounded-full bg-secondary-container text-primary flex items-center justify-center font-caption-medium text-caption-medium">
                          {initials(member)}
                        </span>
                        <span className="font-body-medium text-on-surface">
                          {member.name ?? member.email.split('@')[0]}
                        </span>
                        {member.id === p.me.id && (
                          <span className="px-space-xs py-0.5 rounded-full bg-surface-container font-caption text-caption text-on-surface-variant">
                            {'You'}
                          </span>
                        )}
                      </div>
                    </td>
                    <td className="py-space-md px-space-md text-on-surface-variant">
                      {member.email}
                    </td>
                    <td className="py-space-md px-space-md">
                      <span
                        className={`inline-flex items-center gap-1 px-space-sm py-0.5 rounded-full font-caption-medium text-caption-medium ${roleChip(member.role)}`}
                      >
                        <span className="material-symbols-outlined text-[14px]">
                          {member.role === 'ADMIN' ? 'verified_user' : 'person'}
                        </span>
                        {member.role === 'ADMIN' ? 'Admin' : 'Member'}
                      </span>
                    </td>
                    <td className="py-space-md px-space-md">
                      <span className="inline-flex items-center gap-1.5 font-caption text-caption text-on-surface-variant">
                        <span
                          className={`w-1.5 h-1.5 rounded-full ${member.mfaEnabledAt ? 'bg-emerald-500' : 'bg-outline-variant'}`}
                        />
                        {member.mfaEnabledAt ? 'On' : 'Off'}
                      </span>
                    </td>
                    <td className="py-space-md px-space-md text-on-surface-variant whitespace-nowrap">
                      {date(member.createdAt)}
                    </td>
                    <td className="py-space-md px-space-lg">
                      <div className="flex items-center justify-end gap-space-xs">
                        {memberActions(member)}
                      </div>
                    </td>
                  </tr>
                ))}
                {!p.members.length && (
                  <tr>
                    <td
                      colSpan={6}
                      className="p-6 text-center text-on-surface-variant"
                    >
                      {'No members match that filter.'}
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
          <RecordCards
            label="Workspace members"
            empty="No members match that filter."
            rows={p.members.map((member) => ({
              id: member.id,
              fields: [
                {
                  label: 'Name',
                  value: member.name ?? member.email.split('@')[0],
                },
                {
                  label: 'Email address',
                  value: member.email,
                  multiline: true,
                },
                {
                  label: 'Role',
                  value: member.role === 'ADMIN' ? 'Admin' : 'Member',
                },
                {
                  label: '2FA status',
                  value: member.mfaEnabledAt ? 'On' : 'Off',
                },
                { label: 'Joined date', value: date(member.createdAt) },
              ],
              actions: memberActions(member),
            }))}
          />
        </section>

        <section className="bg-surface-container-lowest rounded-xl shadow-sm overflow-hidden">
          <div className="p-space-lg flex flex-col gap-space-md lg:flex-row lg:items-center lg:justify-between">
            <div>
              <h2 className="font-section-title text-section-title text-on-surface">
                {'Pending invitations'}
              </h2>
              <p className="font-caption text-caption text-on-surface-variant">
                {
                  'Invited users reserve a seat immediately upon request dispatch'
                }
              </p>
            </div>
            <div
              className="flex items-center gap-space-xs overflow-x-auto"
              role="tablist"
              aria-label="Invitation states"
            >
              {tabs.map((entry) => (
                <button
                  key={entry.key}
                  type="button"
                  role="tab"
                  aria-selected={tab === entry.key}
                  className={
                    'px-space-sm py-1 rounded-lg font-caption-medium text-caption-medium whitespace-nowrap transition-colors ' +
                    (tab === entry.key
                      ? 'bg-primary text-on-primary'
                      : 'bg-surface-container text-on-surface-variant hover:bg-surface-container-high')
                  }
                  onClick={() => setTab(entry.key)}
                >
                  {`${entry.label} (${p.invitations[entry.key].length})`}
                </button>
              ))}
            </div>
          </div>
          <ul className="divide-y divide-surface-container-highest/60">
            {p.invitations[tab].map((invitation) => (
              <li
                key={invitation.id}
                className="px-space-lg py-space-md flex flex-col gap-space-sm sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="flex items-start gap-space-sm">
                  <span className="w-8 h-8 rounded-lg bg-surface-container text-secondary flex items-center justify-center shrink-0">
                    <span className="material-symbols-outlined text-[18px]">
                      {'mail'}
                    </span>
                  </span>
                  <div>
                    <p className="font-body-medium text-body-medium text-on-surface break-all">
                      {invitation.email}
                    </p>
                    <p className="font-caption text-caption text-on-surface-variant flex flex-wrap items-center gap-space-xs">
                      <span
                        className={`px-space-xs py-0.5 rounded-full font-caption-medium text-caption-medium ${roleChip(invitation.role)}`}
                      >
                        {invitation.role === 'ADMIN' ? 'Admin' : 'Member'}
                      </span>
                      <span>
                        {`Invited by ${invitation.invitedBy?.name ?? 'an admin'}`}
                      </span>
                      <span>{'·'}</span>
                      <span>{date(invitation.createdAt)}</span>
                      <span>{'·'}</span>
                      <span
                        className={
                          invitation.status === 'EXPIRED'
                            ? 'text-error'
                            : undefined
                        }
                      >
                        {expiry(invitation)}
                      </span>
                    </p>
                  </div>
                </div>
                {invitation.status !== 'ACCEPTED' && (
                  <div className="flex items-center gap-space-sm shrink-0">
                    {invitation.status !== 'REVOKED' && (
                      <button
                        type="button"
                        className="h-9 px-space-md rounded-lg bg-surface-container-low font-body-medium text-body-medium text-on-surface hover:bg-surface-container transition-colors disabled:opacity-50"
                        disabled={p.busyId === invitation.id}
                        onClick={() => p.resend(invitation)}
                      >
                        {invitation.status === 'EXPIRED'
                          ? 'Resend invitation'
                          : 'Resend'}
                      </button>
                    )}
                    <button
                      type="button"
                      className="h-9 px-space-sm rounded-lg font-body-medium text-body-medium text-error hover:bg-error-container transition-colors disabled:opacity-50"
                      disabled={p.busyId === invitation.id}
                      onClick={() =>
                        setConfirming({ kind: 'revoke', invitation })
                      }
                    >
                      {'Revoke'}
                    </button>
                  </div>
                )}
              </li>
            ))}
            {!p.invitations[tab].length && (
              <li className="px-space-lg py-space-lg font-body-dense text-body-dense text-on-surface-variant">
                {`No ${tab} invitations.`}
              </li>
            )}
          </ul>
        </section>
      </div>

      {inviteOpen && (
        <BillingDialog
          title="Invite a team member"
          subtitle={`They'll get an email to join ${p.me.company.name} and choose their own password.`}
          onClose={() => setInviteOpen(false)}
          actions={
            <>
              <button
                type="button"
                className="h-10 px-space-md rounded-lg font-body-medium text-body-medium text-on-surface-variant hover:bg-surface-container transition-colors"
                onClick={() => setInviteOpen(false)}
              >
                {'Cancel'}
              </button>
              <button
                type="submit"
                form="invite-form"
                disabled={inviteBusy}
                className="h-10 px-space-lg rounded-lg bg-primary text-on-primary font-body-medium text-body-medium disabled:opacity-60"
              >
                {inviteBusy ? 'Sending…' : 'Send invitation'}
              </button>
            </>
          }
        >
          <form
            id="invite-form"
            className="flex flex-col gap-space-md"
            onSubmit={submitInvite}
          >
            <div className="rounded-lg bg-secondary-container/50 px-space-md py-space-sm font-caption text-caption text-on-surface-variant inline-flex items-start gap-space-xs">
              <span className="material-symbols-outlined text-[16px] text-primary">
                {'info'}
              </span>
              <span>
                {cap === null
                  ? 'Your plan has no seat limit.'
                  : `Your plan allows up to ${cap} users (${pending} ${pending === 1 ? 'seat is' : 'seats are'} held by pending invitations).`}
              </span>
            </div>
            {inviteError && (
              <div
                role="alert"
                className="rounded-lg bg-error-container text-on-error-container px-space-md py-space-sm font-caption text-caption flex items-start justify-between gap-space-sm"
              >
                <span>{inviteError}</span>
                {invitePending && (
                  <button
                    type="button"
                    className="underline font-caption-medium shrink-0"
                    onClick={() => {
                      const existing = p.invitations.pending.find(
                        (item) => item.email === email.trim(),
                      );
                      if (existing) {
                        p.resend(existing);
                        setInviteOpen(false);
                      }
                    }}
                  >
                    {'Resend it'}
                  </button>
                )}
              </div>
            )}
            <label className="flex flex-col gap-space-xs">
              <span className="font-label-default text-label-default text-on-surface">
                {'Work email'}
              </span>
              <input
                required
                type="email"
                autoComplete="off"
                className="h-10 px-space-sm rounded-lg bg-surface-container-low border border-surface-container-highest font-body-dense text-body-dense outline-none focus:border-primary"
                placeholder="colleague@acme.com"
                value={email}
                onChange={(event) => setEmail(event.target.value)}
              />
            </label>
            <label className="flex flex-col gap-space-xs">
              <span className="font-label-default text-label-default text-on-surface">
                {'Full name'}
              </span>
              <input
                className="h-10 px-space-sm rounded-lg bg-surface-container-low border border-surface-container-highest font-body-dense text-body-dense outline-none focus:border-primary"
                placeholder="e.g. Alex Morgan"
                value={name}
                onChange={(event) => setName(event.target.value)}
              />
            </label>
            <fieldset className="flex flex-col gap-space-xs">
              <legend className="font-label-default text-label-default text-on-surface mb-space-xs">
                {'Assign role'}
              </legend>
              <div className="flex gap-space-sm">
                {(
                  [
                    {
                      value: 'USER',
                      label: 'Member',
                      hint: 'Billing views only',
                    },
                    {
                      value: 'ADMIN',
                      label: 'Admin',
                      hint: 'Full workspace access',
                    },
                  ] as { value: Role; label: string; hint: string }[]
                ).map((option) => (
                  <label
                    key={option.value}
                    className={
                      'flex-1 cursor-pointer rounded-lg border px-space-sm py-space-sm ' +
                      (role === option.value
                        ? 'border-primary bg-secondary-container/40'
                        : 'border-surface-container-highest bg-surface-container-low')
                    }
                  >
                    <input
                      type="radio"
                      name="role"
                      className="sr-only"
                      checked={role === option.value}
                      onChange={() => setRole(option.value)}
                    />
                    <span className="flex items-center justify-between">
                      <span className="font-body-medium text-body-medium text-on-surface">
                        {option.label}
                      </span>
                      <span className="material-symbols-outlined text-[18px] text-primary">
                        {role === option.value
                          ? 'check_circle'
                          : 'radio_button_unchecked'}
                      </span>
                    </span>
                    <span className="font-caption text-caption text-on-surface-variant">
                      {option.hint}
                    </span>
                  </label>
                ))}
              </div>
            </fieldset>
          </form>
        </BillingDialog>
      )}

      {roleTarget && (
        <BillingDialog
          title={`Change role for ${roleTarget.name ?? roleTarget.email}`}
          subtitle="Admins manage billing, members and company settings."
          onClose={() => setRoleTarget(null)}
          actions={
            <button
              type="button"
              className="h-10 px-space-md rounded-lg font-body-medium text-body-medium text-on-surface-variant hover:bg-surface-container"
              onClick={() => setRoleTarget(null)}
            >
              {'Cancel'}
            </button>
          }
        >
          <div className="flex gap-space-sm">
            {(['USER', 'ADMIN'] as Role[]).map((value) => (
              <button
                key={value}
                type="button"
                className={
                  'flex-1 h-10 rounded-lg font-body-medium text-body-medium ' +
                  (roleTarget.role === value
                    ? 'bg-primary text-on-primary'
                    : 'bg-surface-container-low text-on-surface hover:bg-surface-container')
                }
                onClick={() => {
                  p.setRole(roleTarget, value);
                  setRoleTarget(null);
                }}
              >
                {value === 'ADMIN' ? 'Admin' : 'Member'}
              </button>
            ))}
          </div>
        </BillingDialog>
      )}

      {confirming?.kind === 'revoke' && (
        <BillingDialog
          title={`Revoke the invitation to ${confirming.invitation.email}?`}
          subtitle="The link stops working and the seat is released immediately."
          destructive
          onClose={() => setConfirming(null)}
          actions={
            <>
              <button
                type="button"
                className="h-10 px-space-md rounded-lg font-body-medium text-body-medium text-on-surface-variant hover:bg-surface-container"
                onClick={() => setConfirming(null)}
              >
                {'Cancel'}
              </button>
              <button
                type="button"
                className="h-10 px-space-md rounded-lg bg-error text-on-error font-body-medium text-body-medium"
                onClick={() => {
                  p.revoke(confirming.invitation);
                  setConfirming(null);
                }}
              >
                {'Revoke invitation'}
              </button>
            </>
          }
        >
          <p className="font-body-dense text-body-dense text-on-surface-variant">
            {`They will need a new invitation to join ${p.me.company.name}.`}
          </p>
        </BillingDialog>
      )}

      {confirming?.kind === 'mfa' && (
        <BillingDialog
          title={`Reset two-factor for ${confirming.member.name ?? confirming.member.email}?`}
          subtitle="They'll be signed out immediately and asked to set up 2FA again."
          destructive
          onClose={() => setConfirming(null)}
          actions={
            <>
              <button
                type="button"
                className="h-10 px-space-md rounded-lg font-body-medium text-body-medium text-on-surface-variant hover:bg-surface-container"
                onClick={() => setConfirming(null)}
              >
                {'Cancel'}
              </button>
              <button
                type="button"
                className="h-10 px-space-md rounded-lg bg-error text-on-error font-body-medium text-body-medium"
                onClick={() => {
                  p.resetMfa(confirming.member);
                  setConfirming(null);
                }}
              >
                {'Reset two-factor'}
              </button>
            </>
          }
        >
          <div className="rounded-lg bg-secondary-container/50 px-space-md py-space-sm font-caption text-caption text-on-surface-variant inline-flex items-start gap-space-xs">
            <span className="material-symbols-outlined text-[16px] text-primary">
              {'info'}
            </span>
            <span>
              {
                'Session tokens for all active mobile & web apps will be invalidated.'
              }
            </span>
          </div>
        </BillingDialog>
      )}

      {confirming?.kind === 'remove' && (
        <BillingDialog
          title={`Remove ${confirming.member.name ?? confirming.member.email}?`}
          subtitle="They lose access to billing invoices, subscription toggles and audit ledgers immediately."
          destructive
          onClose={() => setConfirming(null)}
          actions={
            <>
              <button
                type="button"
                className="h-10 px-space-md rounded-lg font-body-medium text-body-medium text-on-surface-variant hover:bg-surface-container"
                onClick={() => setConfirming(null)}
              >
                {'Cancel'}
              </button>
              <button
                type="button"
                className="h-10 px-space-md rounded-lg bg-error text-on-error font-body-medium text-body-medium"
                onClick={() => {
                  p.removeMember(confirming.member);
                  setConfirming(null);
                }}
              >
                {'Remove'}
              </button>
            </>
          }
        >
          <div className="rounded-lg bg-surface-container-low px-space-md py-space-sm flex items-center justify-between gap-space-sm">
            <span className="font-body-medium text-body-medium text-on-surface">
              {confirming.member.name ?? confirming.member.email}
            </span>
            <span className="px-space-sm py-0.5 rounded-full bg-error-container text-on-error-container font-caption-medium text-caption-medium">
              {'Seat release'}
            </span>
          </div>
        </BillingDialog>
      )}
    </WorkspaceShell>
  );
}
