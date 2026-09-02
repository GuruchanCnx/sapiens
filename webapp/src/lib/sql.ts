/** SQL helpers for the hand-written queries in the service layer. */

/** Escapes LIKE wildcards so user input is matched literally. */
export function escapeLike(value: string): string {
  return value.replace(/[\\%_]/g, (match) => `\\${match}`);
}

export function likeContains(value: string): string {
  return `%${escapeLike(value.trim())}%`;
}

/**
 * Builds `IN (?,?,?)` safely from a fixed-length array. Values stay bound as parameters —
 * only the placeholder count is interpolated.
 */
export function placeholders(values: readonly unknown[]): string {
  return values.map(() => '?').join(', ');
}
