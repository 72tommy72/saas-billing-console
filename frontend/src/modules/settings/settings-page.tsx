import { useCallback, useState } from 'react';
import { api } from '../../api/client';
import type { CompanyProfile } from '../../api/contracts';
import { ScreenState } from '../../components/screen-state';
import { errorText, useResource } from '../../components/use-resource';
import type { WorkspaceViewProps } from '../../components/workspace';
import { navigateExternal } from '../billing/format';
import { SettingsView } from './settings.view';

export function SettingsPage(p: WorkspaceViewProps) {
  const load = useCallback(() => api.company(), []);
  const company = useResource<CompanyProfile>(load);
  const entitlements = useResource(useCallback(() => api.entitlements(), []));
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  if (company.error)
    return (
      <ScreenState title="Could not load company settings">
        <p>{company.error}</p>
        <button className="text-primary underline" onClick={company.reload}>
          Try again
        </button>
      </ScreenState>
    );
  if (!company.data) return <ScreenState title="Loading company settings…" />;
  return (
    <SettingsView
      {...p}
      company={company.data}
      planName={entitlements.data?.plan?.name ?? null}
      notice={notice}
      error={error}
      saving={saving}
      save={async (input) => {
        setSaving(true);
        setError('');
        setNotice('');
        try {
          const updated = await api.updateCompany(input);
          company.setData?.(updated);
          setNotice('Company profile updated.');
        } catch (err) {
          setError(errorText(err));
        } finally {
          setSaving(false);
        }
      }}
      openPortal={async () => {
        setError('');
        try {
          navigateExternal((await api.portal()).url);
        } catch (err) {
          setError(errorText(err));
        }
      }}
    />
  );
}
