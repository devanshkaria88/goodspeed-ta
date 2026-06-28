/**
 * Narrows a reply's sources to the ones it actually cited.
 *
 * Retrieval hands the model a numbered context, and the model cites the entries
 * it used as `[n]`. Anything retrieved but never cited is not a source for this
 * answer, so it should not appear in the citation list. This keeps the cited
 * chunks (in citation order) and renumbers the markers to stay contiguous, so the
 * inline `[n]` always matches the displayed source order even when the model
 * cited a non-contiguous subset (e.g. [2] and [4] become [1] and [2]).
 *
 * If the reply cited nothing, the retrieved chunks are returned unchanged: there
 * is no citation signal to filter on, and they already passed the relevance floor.
 */
export interface CitedResult {
  content: string;
  chunkIds: string[];
}

// Matches one or more comma-separated numbers inside brackets: [1], [1, 2], [12].
// Adjacent markers like [1][2] are two separate matches, which is what we want.
const CITATION_PATTERN = /\[(\d+(?:\s*,\s*\d+)*)\]/g;

function parseNumbers(group: string): number[] {
  return group
    .split(',')
    .map((part) => Number.parseInt(part.trim(), 10))
    .filter((n) => Number.isInteger(n));
}

export function filterToCitedSources(content: string, retrievedChunkIds: string[]): CitedResult {
  if (retrievedChunkIds.length === 0) return { content, chunkIds: [] };

  const cited = new Set<number>();
  for (const match of content.matchAll(CITATION_PATTERN)) {
    for (const n of parseNumbers(match[1])) {
      if (n >= 1 && n <= retrievedChunkIds.length) cited.add(n);
    }
  }

  // Nothing cited: keep what retrieval surfaced; there is nothing to narrow to.
  if (cited.size === 0) return { content, chunkIds: retrievedChunkIds };

  const ordered = [...cited].sort((a, b) => a - b);
  const renumber = new Map(ordered.map((original, index) => [original, index + 1]));

  const rewritten = content.replace(CITATION_PATTERN, (whole, group: string) => {
    const mapped = parseNumbers(group)
      .map((n) => renumber.get(n))
      .filter((n): n is number => n !== undefined);
    // Leave markers that referenced nothing valid untouched.
    return mapped.length > 0 ? `[${mapped.join(', ')}]` : whole;
  });

  return { content: rewritten, chunkIds: ordered.map((n) => retrievedChunkIds[n - 1]) };
}
