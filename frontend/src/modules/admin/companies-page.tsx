import { useEffect, useState } from 'react';
import { api } from '../../api/client';
import type { AdminCompany, Page } from '../../api/contracts';
import { ScreenState } from '../../components/screen-state';
import { errorText } from '../../components/use-resource';
import type { WorkspaceViewProps } from '../../components/workspace';
import { CompaniesView } from './companies.view';

export function CompaniesPage(p: WorkspaceViewProps) {
  const [search, setSearch] = useState('');
  const [includeDeactivated, setIncludeDeactivated] = useState(false);
  const [page, setPage] = useState<Page<AdminCompany>>({
    data: [],
    nextCursor: null,
  });
  const [busy, setBusy] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [revision, setRevision] = useState(0);
  useEffect(() => {
    let live = true;
    setBusy(true);
    setError('');
    api
      .adminCompanies({ search, includeDeactivated }, undefined, 20)
      .then(
        (result) => {
          if (live) setPage(result);
        },
        (err) => {
          if (live) setError(errorText(err));
        },
      )
      .finally(() => {
        if (live) setBusy(false);
      });
    return () => {
      live = false;
    };
  }, [search, includeDeactivated, revision]);
  async function setActive(company: AdminCompany, active: boolean) {
    setError('');
    try {
      if (active) await api.reactivateCompany(company.id);
      else await api.deactivateCompany(company.id);
      setNotice(`${company.name} is now ${active ? 'active' : 'deactivated'}.`);
      setRevision((value) => value + 1);
    } catch (err) {
      setError(errorText(err));
    }
  }
  if (busy && !page.data.length)
    return <ScreenState title="Loading companies…" />;
  if (error && !page.data.length)
    return (
      <ScreenState title="Could not load companies">
        <p>{error}</p>
      </ScreenState>
    );
  return (
    <CompaniesView
      {...p}
      companies={page.data}
      search={search}
      setSearch={setSearch}
      includeDeactivated={includeDeactivated}
      toggleDeactivated={() => setIncludeDeactivated((value) => !value)}
      busy={busy}
      notice={notice}
      error={error}
      setActive={setActive}
    />
  );
}
