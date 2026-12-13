export const storagePageSize = 6;
export function storagePage<T>(rows: T[], requested: number) {
  const pages = Math.max(1, Math.ceil(rows.length / storagePageSize)),
    page = Math.max(1, Math.min(pages, requested));
  return {
    page,
    pages,
    rows: rows.slice((page - 1) * storagePageSize, page * storagePageSize),
  };
}
