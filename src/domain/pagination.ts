import { z } from 'zod';

const pageSize = 25;
export type ListPage<T> = { items: T[]; next_cursor: string | null };

export function pagePath(path: string, cursor?: string) {
  return path + '?limit=' + pageSize + (cursor ? '&cursor=' + encodeURIComponent(cursor) : '');
}

export function listPageSchema<T>(item: z.ZodType<T>) {
  return z.union([
    z.object({
      items: z.array(item).max(pageSize),
      next_cursor: z.string().max(128).regex(/^[A-Za-z0-9_-]+$/).nullable(),
    }),
    // During a rolling deploy an older API can still return the entire array.
    z.array(item).transform((items): ListPage<T> => ({ items, next_cursor: null })),
  ]);
}
