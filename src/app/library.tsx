import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';

import { libraryFiltersSchema, type LibraryFilters } from '@/domain/community';
import { LibraryResults, LibrarySearch } from '@/presentation/library';
import { Page, Tabs } from '@/presentation/ui';

export default function Library() {
  const params = useLocalSearchParams();
  const initial = libraryFiltersSchema.shape.folder.safeParse(params.folder);
  const [search, setSearch] = useState<{ filters: LibraryFilters; revision: number }>({
    filters: { folder: initial.data ?? 'inbox', order: 'newest' }, revision: 0,
  });
  function apply(filters: LibraryFilters) {
    setSearch({ filters, revision: search.revision + 1 });
  }
  const { folder } = search.filters;
  return <Page>
    <Tabs labels={['Hộp đến', 'Đã gửi']} selected={folder === 'inbox' ? 0 : 1}
      onSelect={index => apply({ ...search.filters, folder: index === 0 ? 'inbox' : 'sent' })} />
    <LibrarySearch key={folder} filters={search.filters} apply={apply} />
    <LibraryResults key={search.revision} filters={search.filters} />
  </Page>;
}
