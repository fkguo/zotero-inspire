// ─────────────────────────────────────────────────────────────────────────────
// ListingLoader: runs the ListingService for the arXiv browser, one run at a
// time — loading the chosen days, retrying one day, or going on with the days
// a run that stopped had not loaded. The days arrive one by one, newest
// first, each shown as soon as its first categories are fetched and filled
// in as the others arrive; a new load cancels the run before it and starts
// from an empty list.
//
//   newest  the newest announcement day (arXiv's /new pages)
//   recent  the last five announcement days
//   week    the announcement days from Monday of the week of the newest
//           scheduled listing up to that listing
//   days    days picked in the calendar
// ─────────────────────────────────────────────────────────────────────────────

import { config } from "../../../../package.json";
import { createAbortController } from "../../inspire/utils";
import {
  addDays,
  latestScheduledListingDate,
  weekdayOf,
  type IsoDate,
} from "../arxivDates";
import { systemClock, type Clock } from "../arxivFetch";
import type { FindEarlyPapers } from "../earlyListing";
import type {
  ListingLoadOptions,
  ListingLoadResult,
  ListingService,
} from "../listingService";
import type {
  ArxivListingEntry,
  DayListing,
  SpecDayListing,
} from "../listingTypes";
import type { ArxivSubscription } from "./subscriptions";

/** The days the window lists */
export type DaySelection =
  | { kind: "newest" }
  | { kind: "recent" }
  | { kind: "week" }
  | { kind: "days"; dates: readonly IsoDate[] };

/** The selections the window can open with (a setting) */
export const OPENING_SELECTIONS = ["newest", "recent", "week"] as const;
export type OpeningSelection = (typeof OPENING_SELECTIONS)[number];

/**
 * The listing days of "this week" at `nowMs`: Monday to Friday of the week
 * of the newest scheduled listing, up to that listing
 */
export function thisWeekDays(nowMs: number): IsoDate[] {
  const newest = latestScheduledListingDate(nowMs);
  const days: IsoDate[] = [];
  for (
    let date = addDays(newest, 1 - weekdayOf(newest));
    date <= newest;
    date = addDays(date, 1)
  ) {
    days.push(date);
  }
  return days;
}

interface Run {
  generation: number;
  controller: AbortController | undefined;
}

interface EarlyQuery {
  controller: AbortController | undefined;
}

export class ListingLoader {
  private subscription: ArxivSubscription | null = null;
  private chosen: DaySelection = { kind: "newest" };
  private loaded: DayListing[] = [];
  private earlyFor: IsoDate | undefined;
  private readonly earlyBySpec = new Map<string, ArxivListingEntry[]>();
  private readonly earlyQueries = new Map<string, EarlyQuery>();
  private early: DayListing | undefined;
  private run: Run | null = null;
  private generation = 0;
  /** What the last load or continuation reported */
  private report: ListingLoadResult | undefined;
  /** Chosen days that had no announcement */
  private readonly withoutAnnouncement = new Set<IsoDate>();
  /**
   * The days of the choice still to load, when known: the days chosen (or
   * this week's) until a run names those it had not loaded
   */
  private pending: IsoDate[] | undefined;
  /** The newest announcement day confirmed in this window */
  private newestDay: IsoDate | undefined;
  /**
   * The place in the list of the day shown while its categories are fetched:
   * the run's next day takes it
   */
  private partial: number | null = null;

  constructor(
    private readonly service: ListingService,
    /** Called whenever days arrive or a run starts or ends */
    private readonly onChange: () => void,
    private readonly clock: Clock = systemClock,
    /**
     * Called with the days of a subscription that are read: a day whose
     * listing arrived complete (all its categories fetched and checked) and
     * is shown, or a chosen day found to have had no announcement
     */
    private readonly onRead?: (
      subscription: ArxivSubscription,
      dates: IsoDate[],
    ) => void,
    private readonly priorityCategories?: () => ReadonlySet<string>,
    private readonly findEarlyPapers?: FindEarlyPapers,
  ) {}

  get selection(): DaySelection {
    return this.chosen;
  }

  /** The days of the listing, in the order they arrived */
  get days(): readonly DayListing[] {
    return this.loaded;
  }

  /** The displayed papers include any early discoveries above the real days. */
  get displayDays(): readonly DayListing[] {
    return this.early ? [this.early, ...this.loaded] : this.loaded;
  }

  get running(): boolean {
    return this.run !== null;
  }

  get checkingEarly(): boolean {
    return this.earlyQueries.size > 0;
  }

  /** What the last load (or continuation) reported, once it has ended */
  get result(): ListingLoadResult | undefined {
    return this.report;
  }

  /**
   * The current run, counted from the window's first: each load, Reload,
   * Continue and day retry is a new one (Back and Forward tell runs apart by
   * it)
   */
  get runNumber(): number {
    return this.generation;
  }

  /**
   * The days of the choice once the runs know them, as Continue needs them
   * (those listed, those without announcement, those not loaded), newest
   * first; undefined during a run, and while the newest day or the last five
   * days are not known (stopped before arXiv named them)
   */
  get choiceDates(): IsoDate[] | undefined {
    if (this.run || !this.pending) return undefined;
    const dates = new Set([
      ...this.loaded.map((day) => day.date),
      ...this.withoutAnnouncement,
      ...this.pending,
    ]);
    return [...dates].sort().reverse();
  }

  /** Chosen days that had no announcement (holidays), oldest first */
  get daysWithoutAnnouncement(): IsoDate[] {
    return [...this.withoutAnnouncement].sort();
  }

  /**
   * Whether a run that stopped can go on (Continue): the days of the choice
   * not loaded yet are known and some are left. (Otherwise — the newest day,
   * or the last five days stopped before their dates were settled — Reload
   * loads the choice again.)
   */
  get canContinue(): boolean {
    if (this.run || !this.subscription || !this.report?.stopped) return false;
    return Boolean(this.pending?.length);
  }

  /**
   * Load `selection` for `subscription` from scratch. `refresh`: fetch the
   * newest listing (and the date index) again even when the cached copies
   * are recent enough.
   */
  async load(
    subscription: ArxivSubscription,
    selection: DaySelection,
    options: { refresh?: boolean } = {},
  ): Promise<void> {
    const run = this.begin();
    const expected =
      this.findEarlyPapers && selection.kind === "newest"
        ? latestScheduledListingDate(this.clock.now())
        : undefined;
    if (
      !expected ||
      expected !== this.earlyFor ||
      subscription.id !== this.subscription?.id ||
      subscription.categories.join() !== this.subscription.categories.join()
    ) {
      this.earlyBySpec.clear();
      this.early = undefined;
    }
    this.earlyFor = expected;
    this.subscription = subscription;
    this.chosen = selection;
    this.loaded = [];
    this.partial = null;
    this.report = undefined;
    this.withoutAnnouncement.clear();
    this.pending =
      selection.kind === "days"
        ? [...selection.dates]
        : selection.kind === "week"
          ? thisWeekDays(this.clock.now())
          : undefined;
    this.onChange();
    const onPreviousNewPage: ListingLoadOptions["onPreviousNewPage"] = expected
      ? (previous) =>
          void this.discoverEarly(run, previous, expected, options.refresh)
      : undefined;
    const result = await this.fetch(run, options.refresh, onPreviousNewPage);
    this.settle(run, result);
    this.finish(run, result);
  }

  /** Load the chosen days again, fetching the newest listing afresh */
  refresh(): Promise<void> {
    if (!this.subscription) return Promise.resolve();
    return this.load(this.subscription, this.chosen, { refresh: true });
  }

  /**
   * Fetch a day that was not complete again; the day is replaced in place.
   * Nothing happens while another run is going on.
   */
  async retryDay(date: IsoDate): Promise<void> {
    const day = this.loaded.find((item) => item.date === date);
    if (!day || !this.subscription || this.run) return;
    const run = this.begin();
    this.onChange();
    try {
      await this.service.reloadDay(this.subscription.categories, date, {
        latest: day.latest,
        priorityCategories: this.priorityCategories,
        signal: run.controller?.signal,
        onDay: (reloaded) => this.receive(run, reloaded),
      });
    } catch (error) {
      Zotero.debug(`[${config.addonName}] arXiv day retry: ${error}`);
    }
    // The notes of the load stay; the day shows how the retry went
    this.finish(run, this.report);
  }

  /**
   * Go on after a run stopped (cancelled, or arXiv refused): the days of the
   * choice not loaded yet are loaded and added after those listed
   */
  async continueLoading(): Promise<void> {
    const subscription = this.subscription;
    const left = this.pending;
    if (!subscription || !left || !this.canContinue) return;
    const newestDay = this.newestDay;
    const run = this.begin();
    this.report = undefined;
    this.onChange();
    let result: ListingLoadResult;
    try {
      result = await this.service.loadDays(subscription.categories, left, {
        signal: run.controller?.signal,
        newestDay,
        priorityCategories: this.priorityCategories,
        onDay: (day) => this.receive(run, day),
        onPartialDay: (day) => this.receive(run, day, true),
      });
    } catch (error) {
      result = this.failed(error);
    }
    this.settle(run, result);
    this.finish(run, result);
  }

  /** Stop the run going on; the days loaded so far stay */
  cancel(): void {
    this.run?.controller?.abort();
    if (!this.checkingEarly) return;
    this.stopEarlyQueries();
    this.onChange();
  }

  dispose(): void {
    this.run?.controller?.abort();
    this.stopEarlyQueries();
    this.generation++;
    this.run = null;
  }

  /** The chosen days, through the service; days arrive at `receive` */
  private async fetch(
    run: Run,
    refresh: boolean | undefined,
    onPreviousNewPage?: ListingLoadOptions["onPreviousNewPage"],
  ): Promise<ListingLoadResult> {
    const categories = this.subscription!.categories;
    const options = {
      signal: run.controller?.signal,
      refresh,
      newestDay: this.newestDay,
      priorityCategories: this.priorityCategories,
      onDay: (day: DayListing) => this.receive(run, day),
      onPartialDay: (day: DayListing) => this.receive(run, day, true),
      onPreviousNewPage,
    };
    try {
      if (this.chosen.kind === "newest") {
        return await this.service.loadNew(categories, options);
      }
      if (this.chosen.kind === "recent") {
        return await this.service.loadRecent(categories, options);
      }
      return await this.service.loadDays(categories, this.pending!, options);
    } catch (error) {
      return this.failed(error);
    }
  }

  /**
   * After a run: the days still to load are those it names as not loaded,
   * or, when it named none (it stopped before it knew its days), those it
   * was given; none when it was not stopped
   */
  private settle(run: Run, result: ListingLoadResult): void {
    if (run.generation !== this.generation) return;
    this.pending = result.stopped ? (result.notLoaded ?? this.pending) : [];
    if (
      result.newestDay &&
      (!this.newestDay || result.newestDay > this.newestDay)
    ) {
      this.newestDay = result.newestDay;
    }
  }

  private begin(): Run {
    this.run?.controller?.abort();
    this.stopEarlyQueries();
    const run: Run = {
      generation: ++this.generation,
      controller: createAbortController(),
    };
    this.run = run;
    return run;
  }

  /** Discover early papers independently of the official listing load. */
  private async discoverEarly(
    run: Run,
    previous: SpecDayListing,
    expected: IsoDate,
    refresh?: boolean,
  ): Promise<void> {
    const find = this.findEarlyPapers;
    const spec = previous.spec;
    if (
      !find ||
      run.generation !== this.generation ||
      run.controller?.signal.aborted ||
      this.earlyQueries.has(spec)
    )
      return;
    const query: EarlyQuery = { controller: createAbortController() };
    this.earlyQueries.set(spec, query);
    try {
      this.onChange();
      if (this.earlyQueries.get(spec) !== query) return;
      const entries = await find(previous, expected, {
        signal: query.controller?.signal,
        refresh,
      });
      if (this.earlyQueries.get(spec) !== query) return;
      this.earlyBySpec.set(spec, entries);
      this.reconcileEarly();
    } catch (error) {
      if (this.earlyQueries.get(spec) === query) {
        Zotero.debug(`[${config.addonName}] arXiv early papers: ${error}`);
      }
    } finally {
      if (this.earlyQueries.get(spec) === query) {
        this.earlyQueries.delete(spec);
        this.onChange();
      }
    }
  }

  private stopEarlyQuery(spec: string): void {
    const query = this.earlyQueries.get(spec);
    this.earlyQueries.delete(spec);
    query?.controller?.abort();
  }

  private stopEarlyQueries(): void {
    for (const spec of this.earlyQueries.keys()) this.stopEarlyQuery(spec);
  }

  /**
   * A day of the current run arrived (`partial`: as far as fetched). It takes
   * the place of the day shown while its categories were fetched, or of the
   * listed day of its date (a retry, a continuation), or is added; the list
   * stays newest first (a continuation can bring a day announced after the
   * run that stopped).
   */
  private receive(run: Run, day: DayListing, partial = false): void {
    if (run.generation !== this.generation) return;
    if (this.partial !== null) this.loaded.splice(this.partial, 1);
    let index = this.loaded.findIndex((item) => item.date <= day.date);
    if (index < 0) index = this.loaded.length;
    this.loaded.splice(
      index,
      this.loaded[index]?.date === day.date ? 1 : 0,
      day,
    );
    this.partial = partial ? index : null;
    if (this.earlyFor && day.date > this.earlyFor) {
      this.earlyBySpec.clear();
      this.stopEarlyQueries();
    } else if (day.date === this.earlyFor) {
      for (const { spec, state } of day.specs) {
        if (state.state !== "complete") continue;
        this.earlyBySpec.delete(spec);
        this.stopEarlyQuery(spec);
      }
    }
    this.reconcileEarly();
    if (!partial && day.status === "complete") this.markRead([day.date]);
    this.onChange();
  }

  private reconcileEarly(): void {
    const date = this.earlyFor;
    if (!date || !this.earlyBySpec.size) {
      this.early = undefined;
      return;
    }
    const official = new Set(
      this.loaded.flatMap((day) => day.entries.map(({ id }) => id)),
    );

    const entries = new Map<string, ArxivListingEntry>();
    for (const spec of this.subscription!.categories) {
      for (const entry of this.earlyBySpec.get(spec) ?? []) {
        if (official.has(entry.id)) continue;
        const previous = entries.get(entry.id);
        if (previous) {
          previous.matchedCategories.push(...entry.matchedCategories);
          previous.streams.push(...entry.streams);
          if (entry.section === "new") previous.section = "new";
        } else {
          entries.set(entry.id, {
            ...entry,
            matchedCategories: [...entry.matchedCategories],
            streams: [...entry.streams],
          });
        }
      }
    }
    this.early = entries.size
      ? {
          date,
          early: true,
          status: "incomplete",
          entries: [...entries.values()],
          specs: [],
          latest: false,
        }
      : undefined;
  }

  private finish(run: Run, result: ListingLoadResult | undefined): void {
    if (run.generation !== this.generation) return;
    this.run = null;
    if (this.partial !== null) {
      // The run ended while the day's categories were fetched: those not
      // fetched are marked as such, and a retry fetches them
      const day = this.loaded[this.partial];
      const reason = result?.stopped?.reason ?? "cancelled";
      this.loaded[this.partial] = {
        ...day,
        specs: day.specs.map((item) =>
          item.state.state === "loading"
            ? {
                spec: item.spec,
                state: {
                  state: "failed",
                  reason,
                  message: "Not requested: loading stopped",
                },
              }
            : item,
        ),
      };
      this.partial = null;
    }
    // A retry ends with the load's result again: its days are marked already
    if (result && result !== this.report && result.noAnnouncementDays) {
      for (const date of result.noAnnouncementDays) {
        this.withoutAnnouncement.add(date);
      }
      this.markRead(result.noAnnouncementDays);
    }
    this.report = result;
    this.onChange();
  }

  private markRead(dates: IsoDate[]): void {
    if (!this.subscription || !dates.length) return;
    try {
      this.onRead?.(this.subscription, dates);
    } catch (error) {
      Zotero.debug(`[${config.addonName}] arXiv reading marks: ${error}`);
    }
  }

  /** The service reports failures in its result; anything thrown is a bug */
  private failed(error: unknown): ListingLoadResult {
    Zotero.debug(`[${config.addonName}] arXiv listing load: ${error}`);
    return {
      days: [],
      stopped: { reason: "network", message: String(error) },
    };
  }
}
