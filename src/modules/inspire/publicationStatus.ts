import { METADATA_BATCH_SIZE } from "./constants";
import { searchLiteratureInBatch } from "./referencesService";
import type { InspireReferenceEntry } from "./types";

/** Backfill records from sidebar caches written before the flags were stored. */
export async function enrichPublicationStatus(
  entries: InspireReferenceEntry[],
  signal?: AbortSignal,
): Promise<void> {
  const byRecid = new Map<string, InspireReferenceEntry[]>();
  for (const entry of entries) {
    if (
      !entry.recid ||
      !/^\d+$/.test(entry.recid) ||
      (entry.refereed !== undefined && entry.citeable !== undefined)
    )
      continue;
    const duplicates = byRecid.get(entry.recid);
    if (duplicates) duplicates.push(entry);
    else byRecid.set(entry.recid, [entry]);
  }

  const recids = [...byRecid.keys()];
  for (
    let offset = 0;
    offset < recids.length && !signal?.aborted;
    offset += METADATA_BATCH_SIZE
  ) {
    const batch = recids.slice(offset, offset + METADATA_BATCH_SIZE);
    const { hits, failedTerms } = await searchLiteratureInBatch(
      batch.map((id) => `recid:${id}`),
      "control_number,refereed,citeable",
      signal,
      true,
    );
    if (signal?.aborted) return;
    const metadata = new Map(
      hits.map((hit) => [String(hit.control_number), hit]),
    );
    const failed = new Set(failedTerms);
    for (const id of batch) {
      if (failed.has(`recid:${id}`)) continue;
      for (const entry of byRecid.get(id) ?? []) {
        entry.refereed = metadata.get(id)?.refereed === true;
        entry.citeable = metadata.get(id)?.citeable === true;
      }
    }
  }
}
