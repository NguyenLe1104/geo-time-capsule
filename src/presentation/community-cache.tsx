import type { QueryClient } from '@tanstack/react-query';

// Library pages and notifications use the same inbox/sent prefixes as their parent screens.
const visibilityKeys = new Set([
  'content', 'opening', 'inbox', 'sent', 'invitations', 'passport', 'nearby', 'meetups',
  'journeys', 'feedback', 'friends', 'blocks',
]);

export function resetVisibility(client: QueryClient) {
  return client.resetQueries({ predicate: ({ queryKey }) =>
    typeof queryKey[0] === 'string' && visibilityKeys.has(queryKey[0]) });
}
