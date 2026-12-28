import { useCallback, useEffect, useMemo, useState } from 'react';
import { api, ApiError } from '../../api/client';
import type {
  Entitlements,
  Invitation,
  InvitationFilter,
  Member,
  Role,
} from '../../api/contracts';
import { ScreenState } from '../../components/screen-state';
import { errorText } from '../../components/use-resource';
import type { WorkspaceViewProps } from '../../components/workspace';
import { csvCell } from '../billing/format';
import { TeamView } from './team.view';

const empty: Record<InvitationFilter, Invitation[]> = {
  pending: [],
  expired: [],
  accepted: [],
  revoked: [],
};
export function TeamPage(p: WorkspaceViewProps) {
  const [members, setMembers] = useState<Member[]>([]);
  const [invitations, setInvitations] = useState(empty);
  const [entitlements, setEntitlements] = useState<Entitlements | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [notice, setNotice] = useState('');
  const [actionError, setActionError] = useState('');
  const [busyId, setBusyId] = useState('');
  const [search, setSearch] = useState('');
  const [revision, setRevision] = useState(0);

  const load = useCallback(async () => {
    setLoadError('');
    try {
      const [memberPage, invitationPage, entitlementsReply] = await Promise.all(
        [
          api.members(),
          api.invitations(undefined, undefined, 50),
          api.entitlements(),
        ],
      );
      const grouped: Record<InvitationFilter, Invitation[]> = {
        pending: [],
        expired: [],
        accepted: [],
        revoked: [],
      };
      for (const invitation of invitationPage.data)
        grouped[invitation.status.toLowerCase() as InvitationFilter].push(
          invitation,
        );
      setMembers(memberPage.data);
      setInvitations(grouped);
      setEntitlements(entitlementsReply);
    } catch (err) {
      setLoadError(errorText(err));
    } finally {
      setLoading(false);
    }
  }, []);
  useEffect(() => {
    void load();
  }, [load, revision]);
  const refresh = () => setRevision((r) => r + 1);

  const filtered = useMemo(() => {
    const term = search.trim().toLowerCase();
    if (!term) return members;
    return members.filter(
      (member) =>
        (member.name ?? '').toLowerCase().includes(term) ||
        member.email.toLowerCase().includes(term),
    );
  }, [members, search]);

  async function invite(input: { email: string; name?: string; role: Role }) {
    setActionError('');
    const invitation = await api.invite(input);
    setNotice(`Invitation sent to ${invitation.email}.`);
    refresh();
    return invitation;
  }
  async function run(id: string, task: () => Promise<unknown>, done: string) {
    if (busyId) return;
    setBusyId(id);
    setActionError('');
    try {
      await task();
      setNotice(done);
      refresh();
    } catch (err) {
      setActionError(errorText(err));
    } finally {
      setBusyId('');
    }
  }
  function exportCsv() {
    const rows = [
      ['Name', 'Email', 'Role', 'Two-factor', 'Joined'],
      ...members.map((member) => [
        member.name ?? '',
        member.email,
        member.role === 'ADMIN' ? 'Admin' : 'Member',
        member.mfaEnabledAt ? 'On' : 'Off',
        member.createdAt,
      ]),
    ];
    const url = URL.createObjectURL(
      new Blob([rows.map((row) => row.map(csvCell).join(',')).join('\r\n')], {
        type: 'text/csv;charset=utf-8',
      }),
    );
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = 'workspace-members.csv';
    anchor.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  if (loading && !members.length)
    return <ScreenState title="Loading your team…" />;
  if (loadError && !members.length)
    return (
      <ScreenState title="Could not load your team">
        <p>{loadError}</p>
        <button className="text-primary underline" onClick={refresh}>
          Try again
        </button>
      </ScreenState>
    );
  return (
    <TeamView
      {...p}
      members={filtered}
      totalMembers={members.length}
      invitations={invitations}
      entitlements={entitlements}
      search={search}
      setSearch={setSearch}
      notice={notice}
      actionError={actionError}
      busyId={busyId}
      dismissNotice={() => {
        setNotice('');
        setActionError('');
      }}
      invite={async (input) => {
        try {
          await invite(input);
          return '';
        } catch (err) {
          if (
            err instanceof ApiError &&
            err.body.code === 'INVITATION_ALREADY_PENDING'
          )
            return 'pending';
          if (err instanceof ApiError && err.body.code === 'PLAN_LIMIT_REACHED')
            return 'seats';
          return errorText(err);
        }
      }}
      resend={(invitation) =>
        run(
          invitation.id,
          () => api.resendInvitation(invitation.id),
          `New link sent to ${invitation.email}.`,
        )
      }
      revoke={(invitation) =>
        run(
          invitation.id,
          () => api.revokeInvitation(invitation.id),
          `Invitation to ${invitation.email} revoked.`,
        )
      }
      removeMember={(member) =>
        run(
          member.id,
          () => api.removeMember(member.id),
          `${member.name ?? member.email} no longer has access.`,
        )
      }
      resetMfa={(member) =>
        run(
          member.id,
          () => api.resetMemberMfa(member.id),
          `Two-factor reset for ${member.name ?? member.email}.`,
        )
      }
      setRole={(member, role) =>
        run(
          member.id,
          () => api.updateMember(member.id, { role }),
          `${member.name ?? member.email} is now ${role === 'ADMIN' ? 'an admin' : 'a member'}.`,
        )
      }
      exportCsv={exportCsv}
    />
  );
}
