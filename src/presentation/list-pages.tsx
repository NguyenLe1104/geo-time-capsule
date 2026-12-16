import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';

import type { ListPage } from '@/domain/pagination';
import { Action, Caption } from './ui';

type Controls = {
  number: number;
  disabled: boolean;
  previous?: () => void;
  next?: () => void;
};

// Keep only cursors in screen state. Query keys retain the prefix used by
// mutations, notifications and the cache reset when a sender is blocked.
export function useListPage<T>(
  name: 'inbox' | 'sent' | 'invitations' | 'journeys',
  load: (cursor?: string) => Promise<ListPage<T>>,
  enabled = true,
) {
  const [history, setHistory] = useState<string[]>([]);
  const cursor = history.at(-1);
  const query = useQuery({
    queryKey: [name, cursor ?? null],
    queryFn: () => load(cursor),
    enabled,
    staleTime: 0,
  });
  const next = query.data?.next_cursor;
  const page: Controls = {
    number: history.length + 1,
    disabled: query.isFetching,
    previous: cursor ? () => setHistory(history.slice(0, -1)) : undefined,
    next: next ? () => setHistory([...history, next]) : undefined,
  };
  function update(label: string, error: unknown = query.error) {
    if (error) return { label: 'Thử lại', onPress: () => void query.refetch() };
    if (cursor) return { label: 'Cập nhật từ đầu', onPress: () => setHistory([]) };
    return { label, onPress: () => void query.refetch() };
  }
  return { query, items: query.data?.items, page, update };
}

export function PageControls({ number, disabled, previous, next }: Controls) {
  if (!previous && !next) return null;
  return <>
    <Caption>Trang {number}</Caption>
    {previous && <Action label="Trang trước" subtle disabled={disabled} onPress={previous} />}
    {next && <Action label="Trang tiếp" disabled={disabled} onPress={next} />}
  </>;
}
