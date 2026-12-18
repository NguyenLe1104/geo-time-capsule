import { useQuery, type QueryKey } from '@tanstack/react-query';
import { useState, type ReactNode } from 'react';

import { useCapsuleSession } from './auth';
import { Action, Field, Loading, Problem } from './ui';

export function useCommunityProfile() {
  const { api } = useCapsuleSession();
  return useQuery({ queryKey: ['community-profile'], queryFn: api.profile, staleTime: 0 });
}

export function QueryStatus({ query, refresh }: {
  query: { isFetching: boolean; error: unknown; refetch: () => unknown };
  refresh?: string;
}) {
  const label = query.error ? 'Thử lại' : refresh;
  return <>
    {query.isFetching && <Loading />}
    <Problem error={query.error} />
    {label && <Action label={label} subtle
      disabled={query.isFetching} onPress={() => void query.refetch()} />}
  </>;
}

export function UsernameField({ label, value, onChange, disabled }: {
  label: string; value: string; onChange: (value: string) => void; disabled?: boolean;
}) {
  return <Field accessibilityLabel={label} placeholder={label} value={value} editable={!disabled}
    autoCapitalize="none" autoCorrect={false} onChangeText={onChange} />;
}

export function usernameInput(value: string) {
  return value.trim().replace(/^@/, '').toLowerCase();
}

// For endpoints returning the whole collection, mount cards in small batches.
export function ExpandableList<T>({ items, render }: { items: T[]; render: (item: T) => ReactNode }) {
  const [limit, setLimit] = useState(20);
  return <>
    {items.slice(0, limit).map(render)}
    {limit < items.length && <Action label="Xem thêm" subtle onPress={() => setLimit(limit + 20)} />}
  </>;
}

// Keep previous offsets so navigation works even when the server changes the page size.
export function useOffsetPage<T extends { next_offset: number | null }>(
  key: QueryKey, load: (offset: number) => Promise<T>,
) {
  const [history, setHistory] = useState<number[]>([]);
  const offset = history.at(-1) ?? 0;
  const query = useQuery({ queryKey: [...key, offset], queryFn: () => load(offset), staleTime: 0 });
  const next = query.data?.next_offset;
  const page = {
    number: history.length + 1,
    disabled: query.isFetching,
    previous: history.length ? () => setHistory(history.slice(0, -1)) : undefined,
    next: next != null && next > offset ? () => setHistory([...history, next]) : undefined,
  };
  return { page, query, restart: () => setHistory([]) };
}
