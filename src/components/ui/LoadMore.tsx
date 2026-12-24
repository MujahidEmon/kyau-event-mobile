import { Button } from './Button';

export function LoadMore({
  shown,
  total,
  query,
}: {
  shown: number;
  total?: number;
  query: {
    hasNextPage: boolean;
    isFetchingNextPage: boolean;
    isFetchNextPageError: boolean;
    fetchNextPage: () => Promise<unknown>;
  };
}) {
  if (!query.hasNextPage) return null;
  const count = total ? ` (${shown} of ${total})` : '';
  return (
    <Button
      label={
        query.isFetchingNextPage
          ? 'Loading more…'
          : query.isFetchNextPageError
            ? 'Could not load more. Try again'
            : `Load more${count}`
      }
      variant="secondary"
      icon="chevron-down"
      loading={query.isFetchingNextPage}
      disabled={query.isFetchingNextPage}
      fullWidth
      onPress={() => void query.fetchNextPage()}
    />
  );
}
