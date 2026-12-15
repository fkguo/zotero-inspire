import type { ClickModifiers } from "../../../utils/clickSelection";
import { CHART_MAX_BAR_WIDTH } from "../constants";
import { isDarkMode } from "../styles";
import type { ChartBin, InspireReferenceEntry } from "../types";

export type ChartMode = "year" | "citation";
type CitationValue = (entry: InspireReferenceEntry) => number;

export function distributionBarCount(width: number): number {
  return Math.max(
    10,
    Math.min(Math.floor((width - 16 + 3) / (CHART_MAX_BAR_WIDTH + 3)), 20),
  );
}

export function computeYearStats(
  entries: InspireReferenceEntry[],
  maxBars: number = 10,
  selected?: ReadonlySet<string>,
): ChartBin[] {
  const yearCounts = new Map<number, number>();
  // Count entries per year
  for (const entry of entries) {
    const year = parseInt(entry.year || "0", 10);
    if (year > 0) {
      yearCounts.set(year, (yearCounts.get(year) || 0) + 1);
    }
  }
  return computeYearBins(yearCounts, maxBars, selected);
}

export function computeYearBins(
  yearCounts: ReadonlyMap<number, number>,
  maxBars: number,
  selected?: ReadonlySet<string>,
): ChartBin[] {
  if (selected?.size) return selectedYearBins(yearCounts, maxBars, selected);
  if (yearCounts.size === 0) return [];
  const MAX_BARS = maxBars;
  const MIN_COUNT_PER_BIN = 3; // Minimum papers to warrant a separate bin

  // Sort years chronologically
  const sorted = Array.from(yearCounts.entries()).sort((a, b) => a[0] - b[0]);
  const totalCount = sorted.reduce((sum, [, count]) => sum + count, 0);

  // Helper to format year label (use last 2 digits with apostrophe)
  const formatYearLabel = (startYear: number, endYear?: number): string => {
    const startStr = "'" + String(startYear).slice(-2);
    if (endYear === undefined || endYear === startYear) {
      return startStr;
    }
    const endStr = "'" + String(endYear).slice(-2);
    return `${startStr}-${endStr}`;
  };

  // Helper to create a bin from years array
  const createBin = (years: number[]): ChartBin => {
    const count = years.reduce((sum, y) => sum + (yearCounts.get(y) || 0), 0);
    return {
      label: formatYearLabel(years[0], years[years.length - 1]),
      count,
      years,
      key:
        years.length === 1
          ? String(years[0])
          : `${years[0]}-${years[years.length - 1]}`,
    };
  };

  // If few unique years, just create one bin per year
  if (sorted.length <= MAX_BARS) {
    return sorted.map(([year, count]) => ({
      label: formatYearLabel(year),
      count,
      years: [year],
      key: String(year),
    }));
  }

  // Strategy: Merge sparse early years, keep recent years separate
  // Phase 1: Start from the oldest years, greedily merge until we have enough papers
  const targetCountPerBin = Math.max(
    MIN_COUNT_PER_BIN,
    Math.ceil(totalCount / MAX_BARS),
  );
  let bins: ChartBin[] = [];
  let currentYears: number[] = [];
  let currentCount = 0;

  for (let i = 0; i < sorted.length; i++) {
    const [year, count] = sorted[i];
    currentYears.push(year);
    currentCount += count;

    const remainingYears = sorted.length - i - 1;
    const remainingBins = MAX_BARS - bins.length - 1;

    // Create a bin if:
    // 1. We have enough papers, OR
    // 2. We need to leave room for remaining years (one year per bin for recent years)
    const shouldCreateBin =
      currentCount >= targetCountPerBin ||
      (remainingYears <= remainingBins && currentCount > 0) ||
      i === sorted.length - 1;

    if (shouldCreateBin && currentYears.length > 0) {
      bins.push(createBin(currentYears));
      currentYears = [];
      currentCount = 0;
    }
  }

  // Phase 2: If too many bins, merge small adjacent bins from the beginning
  while (bins.length > MAX_BARS && bins.length >= 2) {
    // Find the pair with smallest combined count to merge
    let minSum = Infinity;
    let mergeIdx = 0;
    for (let i = 0; i < bins.length - 1; i++) {
      const sum = bins[i].count + bins[i + 1].count;
      if (sum < minSum) {
        minSum = sum;
        mergeIdx = i;
      }
    }
    const allYears = [
      ...(bins[mergeIdx].years || []),
      ...(bins[mergeIdx + 1].years || []),
    ].sort((a, b) => a - b);
    bins = [
      ...bins.slice(0, mergeIdx),
      createBin(allYears),
      ...bins.slice(mergeIdx + 2),
    ];
  }

  // Phase 3: Merge tiny leading bins (very few papers in early years)
  while (
    bins.length > 3 &&
    bins[0].count < MIN_COUNT_PER_BIN &&
    bins[0].count + bins[1].count < targetCountPerBin * 1.5
  ) {
    const allYears = [...(bins[0].years || []), ...(bins[1].years || [])].sort(
      (a, b) => a - b,
    );
    bins = [createBin(allYears), ...bins.slice(2)];
  }

  return bins;
}

function yearRange(key: string): [number, number] {
  const [start, end = start] = key.split("-").map(Number);
  return [start, end];
}

function selectedYearBins(
  counts: ReadonlyMap<number, number>,
  maxBars: number,
  selected: ReadonlySet<string>,
): ChartBin[] {
  const ranges = [...selected]
    .map((key) => ({ key, bounds: yearRange(key) }))
    .sort((a, b) => a.bounds[0] - b.bounds[0]);
  const gaps = Array.from(
    { length: ranges.length + 1 },
    () => new Map<number, number>(),
  );
  const active = ranges.map(({ key, bounds: [start, end] }) => ({
    key,
    label:
      start === end
        ? `'${String(start).slice(-2)}`
        : `'${String(start).slice(-2)}–'${String(end).slice(-2)}`,
    count: 0,
  }));
  for (const [year, count] of counts) {
    const index = ranges.findIndex(({ bounds: [, end] }) => year <= end);
    if (index < 0) gaps[gaps.length - 1].set(year, count);
    else if (year >= ranges[index].bounds[0]) active[index].count += count;
    else gaps[index].set(year, count);
  }
  const remaining = Math.max(1, maxBars - active.length);
  const nonempty = gaps.filter((gap) => gap.size).length;
  const budget = Math.max(1, Math.floor(remaining / Math.max(1, nonempty)));
  return gaps.flatMap((gap, i) => [
    ...computeYearBins(gap, budget),
    ...(active[i] ? [active[i]] : []),
  ]);
}

/** Full search hits carry an explicit flag. Older reference cache entries may not. */
export function isCitationChartEntry(entry: InspireReferenceEntry): boolean {
  return entry.citeable !== false;
}

const citationRanges: ReadonlyArray<{
  label: string;
  min: number;
  max: number;
}> = [
  { label: "0", min: 0, max: 0 },
  { label: "1-9", min: 1, max: 9 },
  { label: "10-49", min: 10, max: 49 },
  { label: "50-99", min: 50, max: 99 },
  { label: "100-249", min: 100, max: 249 },
  { label: "250-499", min: 250, max: 499 },
  { label: "500+", min: 500, max: Number.MAX_SAFE_INTEGER },
];

export function citationBinsFromCounts(
  counts: ReadonlyMap<number, number>,
): ChartBin[] {
  return citationRanges.map(({ label, min, max }) => ({
    label,
    count: counts.get(min) ?? 0,
    range: [min, max],
    key: label,
  }));
}

export function computeCitationStats(
  entries: InspireReferenceEntry[],
  citationValue: CitationValue,
): ChartBin[] {
  const counts = new Map<number, number>();
  for (const entry of entries) {
    if (!isCitationChartEntry(entry)) continue;
    const citationCount = citationValue(entry);
    const range = citationRanges.find(
      ({ min, max }) => citationCount >= min && citationCount <= max,
    );
    if (range) counts.set(range.min, (counts.get(range.min) ?? 0) + 1);
  }
  return citationBinsFromCounts(counts);
}

/**
 * Get the citation value that should be used for chart calculations.
 * When excludeSelfCitations is enabled and data is available, prefer the
 * citationCountWithoutSelf field. Otherwise fall back to the standard citationCount.
 */
export function getEntryCitationValue(
  entry: InspireReferenceEntry,
  excludeSelf = false,
): number {
  if (excludeSelf) {
    if (typeof entry.citationCountWithoutSelf === "number") {
      return entry.citationCountWithoutSelf;
    }
  }
  if (typeof entry.citationCount === "number") {
    return entry.citationCount;
  }
  if (typeof entry.citationCountWithoutSelf === "number") {
    return entry.citationCountWithoutSelf;
  }
  return 0;
}

export function calculateHIndex(citations: number[]): number {
  if (citations.length === 0) return 0;

  // Sort in descending order
  const sorted = [...citations].sort((a, b) => b - a);

  // Find h: largest index where sorted[i] >= i + 1
  let h = 0;
  for (let i = 0; i < sorted.length; i++) {
    if (sorted[i] >= i + 1) {
      h = i + 1;
    } else {
      break;
    }
  }
  return h;
}

export function summarizeCitations(
  entries: readonly InspireReferenceEntry[],
  citationValue: CitationValue,
): { total: number; hIndex: number; average: number } {
  const citations = entries.map(citationValue);
  const total = citations.reduce((sum, citation) => sum + citation, 0);
  return {
    total,
    hIndex: calculateHIndex(citations),
    average: entries.length ? total / entries.length : 0,
  };
}

export function matchesChartFilter(
  entry: InspireReferenceEntry,
  mode: ChartMode,
  selected: ReadonlySet<string>,
  citationValue: CitationValue,
): boolean {
  if (!selected.size) return true;

  if (mode === "year") {
    const year = Number(entry.year);
    return (
      year > 0 &&
      [...selected].some((key) => {
        const [start, end] = yearRange(key);
        return year >= start && year <= end;
      })
    );
  }
  if (!isCitationChartEntry(entry)) return false;
  const citations = citationValue(entry);
  return citationRanges.some(
    ({ label, min, max }) =>
      selected.has(label) && citations >= min && citations <= max,
  );
}

/** Draw the same interactive distribution bars in either literature view. */
export function renderDistributionBars(
  wrapper: HTMLElement,
  containerWidth: number,
  stats: readonly ChartBin[],
  selected: ReadonlySet<string>,
  onSelect: (key: string, event: ClickModifiers) => void,
): void {
  // Create SVG - use actual pixel dimensions, no viewBox scaling
  const SVG_NS = "http://www.w3.org/2000/svg";
  const doc = wrapper.ownerDocument;

  const svg = doc.createElementNS(SVG_NS, "svg") as SVGSVGElement;

  // Chart dimensions in actual pixels
  const chartHeight = 80; // Fixed chart area height
  const barGap = 4;

  // Calculate bar width first to determine if labels need rotation
  const MAX_BAR_WIDTH_RENDER = CHART_MAX_BAR_WIDTH;
  const MIN_BAR_WIDTH_RENDER = 15;
  const basePadding = { top: 4, right: 8, left: 8 };
  const availableWidth = containerWidth - basePadding.left - basePadding.right;
  const totalGaps = (stats.length - 1) * barGap;
  const calculatedBarWidth = (availableWidth - totalGaps) / stats.length;
  const barWidth = Math.max(
    MIN_BAR_WIDTH_RENDER,
    Math.min(calculatedBarWidth, MAX_BAR_WIDTH_RENDER),
  );

  // Determine if labels should be rotated (when bars are narrow or many)
  const rotateLabels = barWidth < 38 || stats.length > 8;
  // Increase bottom padding when labels are rotated to accommodate angled text
  const padding = { ...basePadding, bottom: rotateLabels ? 42 : 24 };
  const svgHeight = chartHeight + padding.top + padding.bottom;

  // Use actual container width
  // FIX-PANEL-WIDTH-OVERFLOW: Add style constraints to prevent SVG from expanding
  svg.setAttribute("width", "100%");
  svg.setAttribute("height", String(svgHeight));
  svg.style.cssText = `
    max-width: 100%;
    width: 100%;
    display: block;
    overflow: hidden;
  `;
  // No viewBox - draw in actual pixels, SVG will naturally fill width

  const maxCount = Math.max(...stats.map((s) => s.count), 1);

  const actualTotalWidth = stats.length * barWidth + totalGaps;
  const startX = padding.left + (availableWidth - actualTotalWidth) / 2;

  // Create bars
  const fragment = doc.createDocumentFragment();

  // Colors for bars - dark mode aware
  const dark = isDarkMode(doc);
  const selectedColor = dark ? "#60a5fa" : "#3b82f6"; // blue-400/500 for selected
  const unselectedColor = dark ? "#3b82f6" : "#93c5fd"; // blue-500/300 for unselected
  const labelColor = dark ? "#a0a0a5" : "#4a4a4f"; // axis label color
  const countSelectedColor = "#ffffff"; // white on selected bar
  const countUnselectedColor = dark ? "#c7d2fe" : "#1e3a5f"; // count label on unselected

  // Label positioning for rotated labels
  const labelBaseline = padding.top + chartHeight + (rotateLabels ? 14 : 16);
  const rotationAngle = -35; // Negative for counter-clockwise rotation

  stats.forEach((bin, index) => {
    const barHeight = Math.max((bin.count / maxCount) * chartHeight, 2); // Minimum height of 2
    const x = startX + index * (barWidth + barGap);
    const y = padding.top + chartHeight - barHeight;

    // Bar group
    const g = doc.createElementNS(SVG_NS, "g") as SVGGElement;
    g.setAttribute("class", "zinspire-chart-bar-group");
    g.dataset.key = bin.key;

    // Bar rectangle
    const isSelected = selected.has(bin.key);
    g.setAttribute("role", "button");
    g.setAttribute("tabindex", "0");
    g.setAttribute("aria-pressed", String(isSelected));
    g.setAttribute("aria-label", `${bin.label}: ${bin.count}`);
    g.style.cursor = "pointer";
    const rect = doc.createElementNS(SVG_NS, "rect") as SVGRectElement;
    rect.setAttribute("x", String(x));
    rect.setAttribute("y", String(y));
    rect.setAttribute("width", String(barWidth));
    rect.setAttribute("height", String(barHeight));
    rect.setAttribute("rx", "2");
    rect.setAttribute(
      "class",
      `zinspire-chart-bar${isSelected ? " selected" : ""}`,
    );
    rect.setAttribute("fill", isSelected ? selectedColor : unselectedColor);

    // Tooltip
    const title = doc.createElementNS(SVG_NS, "title") as SVGTitleElement;
    title.textContent = `${bin.label}: ${bin.count} ${bin.count === 1 ? "paper" : "papers"}`;
    rect.appendChild(title);
    g.addEventListener(
      "mouseenter",
      () => (rect.style.filter = "brightness(0.85)"),
    );
    g.addEventListener("mouseleave", () => (rect.style.filter = ""));
    g.addEventListener("keydown", (event) => {
      if (event.key !== "Enter" && event.key !== " ") return;
      event.preventDefault();
      event.stopPropagation();
      onSelect(bin.key, event);
      wrapper.querySelector<HTMLElement>(`[data-key="${bin.key}"]`)?.focus();
    });

    // X-axis label
    const text = doc.createElementNS(SVG_NS, "text") as SVGTextElement;
    const labelX = x + barWidth / 2;
    text.setAttribute("y", String(labelBaseline));
    if (rotateLabels) {
      // Use "end" anchor so all labels align at their top (text end) regardless of length
      // Shift x position right so the rotated text end sits under the bar center
      const adjustedX = labelX + 11;
      text.setAttribute("x", String(adjustedX));
      text.setAttribute("text-anchor", "end");
      text.setAttribute(
        "transform",
        `rotate(${rotationAngle} ${adjustedX} ${labelBaseline})`,
      );
    } else {
      text.setAttribute("x", String(labelX));
      text.setAttribute("text-anchor", "middle");
    }
    text.setAttribute("font-size", "11");
    text.setAttribute("fill", labelColor);
    text.textContent = bin.label;

    // Count label on top of bar (only if bar is tall enough)
    if (barHeight > 18 && bin.count > 0) {
      const countText = doc.createElementNS(SVG_NS, "text") as SVGTextElement;
      countText.setAttribute("x", String(x + barWidth / 2));
      countText.setAttribute("y", String(y + 14));
      countText.setAttribute("text-anchor", "middle");
      countText.setAttribute("font-size", "10");
      countText.setAttribute(
        "fill",
        isSelected ? countSelectedColor : countUnselectedColor,
      );
      countText.textContent = String(bin.count);
      g.appendChild(countText);
    }

    g.appendChild(rect);
    g.appendChild(text);
    fragment.appendChild(g);
  });

  svg.appendChild(fragment);

  // Event delegation for bar clicks
  svg.addEventListener("click", (event) => {
    const target = event.target as Element;
    const group = target.closest(".zinspire-chart-bar-group");
    if (group) {
      const key = (group as HTMLElement).dataset.key;
      if (key) {
        onSelect(key, event);
      }
    }
  });

  wrapper.appendChild(svg);
}
