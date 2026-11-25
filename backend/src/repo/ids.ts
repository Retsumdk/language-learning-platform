/** Ids are opaque to the API; the memory store mints them in a stable, sortable form for tests. */
export function nextId(prefix: string, sequence: number): string {
  return `${prefix}_${String(sequence).padStart(4, "0")}`;
}
