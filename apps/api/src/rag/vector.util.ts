/**
 * pgvector accepts a bracketed, comma-separated literal that we cast with
 * `$n::vector`. Keeping this in one place avoids ad-hoc formatting at call sites.
 */
export function toVectorLiteral(values: number[]): string {
  return `[${values.join(',')}]`;
}
