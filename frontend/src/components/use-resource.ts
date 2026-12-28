import { useEffect, useState } from 'react';

export function useResource<T>(load: () => Promise<T>) {
  const [data, setData] = useState<T>();
  const [error, setError] = useState('');
  const [revision, setRevision] = useState(0);
  useEffect(() => {
    let current = true;
    setError('');
    load().then(
      (result) => {
        if (current) setData(result);
      },
      (err: unknown) => {
        if (current) setError(errorText(err));
      },
    );
    return () => {
      current = false;
    };
  }, [load, revision]);
  return { data, error, reload: () => setRevision((r) => r + 1), setData };
}
export function errorText(err: unknown) {
  return err instanceof Error
    ? err.message
    : 'Something went wrong. Try again.';
}
