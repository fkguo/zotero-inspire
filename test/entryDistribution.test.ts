import { describe, expect, it } from "vitest";
import {
  computeCitationStats,
  computeYearBins,
  matchesChartFilter,
} from "../src/modules/inspire/panel/entryDistribution";
import type { InspireReferenceEntry } from "../src/modules/inspire/types";

describe("INSPIRE distribution selection", () => {
  it("keeps the exact selected year interval when the first year is filtered out", () => {
    const years = new Map(Array.from({ length: 18 }, (_, n) => [2000 + n, 1]));
    const key = computeYearBins(years, 10)[0].key;
    expect(key).toBe("2000-2002");
    years.delete(2000);
    const changed = computeYearBins(years, 20, new Set([key]));
    expect(changed[0]).toMatchObject({ key, count: 2 });
    expect(changed.reduce((count, bin) => count + bin.count, 0)).toBe(17);
    years.delete(2001);
    years.delete(2002);
    expect(computeYearBins(years, 10, new Set([key]))[0]).toMatchObject({
      key,
      count: 0,
    });
  });

  it("counts and selects the same citeable papers in the zero-citation bin", () => {
    const entries = [
      { citeable: true, citationCount: 0 },
      { citeable: true, citationCount: 1 },
      { citeable: false, citationCount: 0 },
    ] as InspireReferenceEntry[];
    const value = (entry: InspireReferenceEntry) => entry.citationCount ?? 0;
    expect(computeCitationStats(entries, value)[0].count).toBe(1);
    expect(
      entries.filter((entry) =>
        matchesChartFilter(entry, "citation", new Set(["0"]), value),
      ),
    ).toEqual([entries[0]]);
  });
});
