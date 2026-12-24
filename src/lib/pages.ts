interface PageMeta {
  page?: number;
  totalPages?: number;
}

export function nextPageParam(lastPage: { meta?: PageMeta | null }): number | undefined {
  const page = lastPage.meta?.page ?? 1;
  return page < (lastPage.meta?.totalPages ?? 1) ? page + 1 : undefined;
}

/** Flatten pages, dropping rows that shifted onto a later page between requests. */
export function mergePages<T extends { id: string }>(pages: { data: T[] }[] | undefined): T[] {
  const rows = new Map<string, T>();
  for (const page of pages ?? []) {
    for (const row of page.data) if (!rows.has(row.id)) rows.set(row.id, row);
  }
  return [...rows.values()];
}
