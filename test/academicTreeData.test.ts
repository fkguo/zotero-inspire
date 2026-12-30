import { describe, it, expect, vi, beforeEach } from "vitest";
const mocks = vi.hoisted(() => ({
  fetch: vi.fn(),
  get: vi.fn(),
  set: vi.fn(),
}));
vi.mock("../src/modules/inspire/rateLimiter", () => ({
  inspireFetch: mocks.fetch,
}));
vi.mock("../src/modules/inspire/localCache", () => ({
  localCache: { get: mocks.get, set: mocks.set },
}));
const signal = () => new AbortController().signal;
const row = (id: string) => ({
  id,
  metadata: { name: { value: `Author ${id}` }, advisors: [] },
});
const response = (data: unknown) => ({
  ok: true,
  status: 200,
  json: async () => data,
});
const advisor = (id: string, degree = "phd", hidden = false) => ({
  name: `Author ${id}`,
  degree_type: degree,
  hidden,
  record: { $ref: `https://inspirehep.net/api/authors/${id}` },
});
const student = (id: string, ...advisors: unknown[]) => ({
  id,
  metadata: { name: { value: `Author ${id}` }, advisors },
});
const search = (hits: unknown[], total: unknown = hits.length) =>
  response({ hits: { hits, total } });
const query = (url: string) => new URL(url).searchParams.get("q");
beforeEach(() => {
  vi.resetModules();
  vi.clearAllMocks();
  mocks.get.mockResolvedValue(null);
  mocks.set.mockResolvedValue(undefined);
});
describe("academic tree data source", () => {
  it("shares one exact-author request between sidebar and tree and preserves shared profile data", async () => {
    const { academicTreeSource } =
      await import("../src/modules/inspire/academicTreeDataService");
    const { fetchAuthorProfile } =
      await import("../src/modules/inspire/authorProfileService");
    let complete!: (value: unknown) => void;
    mocks.fetch.mockImplementation(
      () =>
        new Promise((resolve) => {
          complete = resolve;
        }),
    );
    const sidebar = fetchAuthorProfile({ recid: "20", fullName: "Display" });
    const tree = academicTreeSource.profile("20", signal());
    await vi.waitFor(() => expect(mocks.fetch).toHaveBeenCalledTimes(1));
    complete(
      response({
        id: "20",
        metadata: {
          name: { value: "Surname, Given", preferred_name: "Given Surname" },
          positions: [{ institution: "Past", rank: "PHD", end_date: "2007" }],
        },
      }),
    );
    const [a, b] = await Promise.all([sidebar, tree]);
    expect(a?.currentPosition?.institution).toBe("Past");
    expect(b.currentPosition).toBeUndefined();
    expect(b.canonicalName).toBe("Surname, Given");
    expect(b.positions?.[0].endDate).toBe("2007");
    expect(
      (await fetchAuthorProfile({ recid: "20", fullName: "" }))?.currentPosition
        ?.institution,
    ).toBe("Past");
    expect(mocks.fetch).toHaveBeenCalledTimes(1);
  });
  it("a stopped tree does not cancel a simultaneous sidebar profile", async () => {
    const { fetchAuthorRecord } =
      await import("../src/modules/inspire/authorProfileRecords");
    let complete!: (value: unknown) => void;
    mocks.fetch.mockImplementation(
      () =>
        new Promise((resolve) => {
          complete = resolve;
        }),
    );
    const stop = new AbortController();
    const a = fetchAuthorRecord("21", stop.signal);
    const b = fetchAuthorRecord("21", signal());
    const stopped = expect(a).rejects.toMatchObject({ name: "AbortError" });
    await vi.waitFor(() => expect(mocks.fetch).toHaveBeenCalledTimes(1));
    stop.abort();
    await stopped;
    expect(mocks.fetch.mock.calls[0][1].signal.aborted).toBe(false);
    complete(response(row("21")));
    expect((await b).recid).toBe("21");
  });
  it("upgrades old cached profiles once and serves subsequent sidebar and tree visits", async () => {
    const { academicTreeSource } =
      await import("../src/modules/inspire/academicTreeDataService");
    const { fetchAuthorProfile } =
      await import("../src/modules/inspire/authorProfileService");
    mocks.get.mockResolvedValue({
      data: {
        profile: { recid: "22", name: "Legacy", profileVersion: 2 },
        fetchedAt: Date.now(),
      },
    });
    mocks.fetch.mockResolvedValue(response(row("22")));
    expect(
      (await fetchAuthorProfile({ recid: "22", fullName: "" }))?.profileVersion,
    ).toBe(3);
    await academicTreeSource.profile("22", signal());
    expect(mocks.fetch).toHaveBeenCalledTimes(1);
  });
  it("a slow old request cannot overwrite a forced refresh", async () => {
    const { fetchAuthorRecord } =
      await import("../src/modules/inspire/authorProfileRecords");
    let oldComplete!: (value: unknown) => void;
    mocks.fetch.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          oldComplete = resolve;
        }),
    );
    const old = fetchAuthorRecord("23", signal());
    await vi.waitFor(() => expect(mocks.fetch).toHaveBeenCalledTimes(1));
    mocks.fetch.mockResolvedValueOnce(
      response({ id: "23", metadata: { name: { value: "Fresh" } } }),
    );
    expect((await fetchAuthorRecord("23", signal(), true)).name).toBe("Fresh");
    oldComplete(response({ id: "23", metadata: { name: { value: "Old" } } }));
    await old;
    expect((await fetchAuthorRecord("23", signal())).name).toBe("Fresh");
    expect(mocks.set).toHaveBeenCalledTimes(1);
  });
  it("full student search records seed the sidebar cache without another request", async () => {
    const { academicTreeSource } =
      await import("../src/modules/inspire/academicTreeDataService");
    const { fetchAuthorProfile } =
      await import("../src/modules/inspire/authorProfileService");
    mocks.fetch.mockResolvedValue(
      response({ hits: { hits: [row("24")], total: 1 } }),
    );
    await academicTreeSource.students("1", 1, signal());
    expect(
      (await fetchAuthorProfile({ recid: "24", fullName: "" }))?.name,
    ).toBe("Author 24");
    expect(mocks.fetch).toHaveBeenCalledTimes(1);
  });
  it("uses the limited fetch wrapper, fresh disk cache and then memory cache", async () => {
    const { academicTreeSource } =
      await import("../src/modules/inspire/academicTreeDataService");
    mocks.get.mockResolvedValue({
      data: {
        profile: {
          recid: "1",
          name: "Cached",
          advisors: [],
          profileVersion: 3,
          positions: [],
        },
        fetchedAt: Date.now(),
      },
    });
    expect((await academicTreeSource.profile("1", signal())).name).toBe(
      "Cached",
    );
    await academicTreeSource.profile("1", signal());
    expect(mocks.get).toHaveBeenCalledTimes(1);
    expect(mocks.fetch).not.toHaveBeenCalled();
  });
  it("refetches expired disk data rather than renewing its timestamp", async () => {
    const { academicTreeSource } =
      await import("../src/modules/inspire/academicTreeDataService");
    mocks.get.mockResolvedValue({
      data: {
        profile: { recid: "2", name: "Old", profileVersion: 3, positions: [] },
        fetchedAt: Date.now() - 3 * 3600000,
      },
    });
    mocks.fetch.mockResolvedValue(response(row("2")));
    expect((await academicTreeSource.profile("2", signal())).name).toBe(
      "Author 2",
    );
    expect(mocks.fetch).toHaveBeenCalledWith(
      "https://inspirehep.net/api/authors/2",
      { signal: expect.anything() },
    );
    expect(mocks.set).toHaveBeenCalledWith(
      "author_profile",
      "v3:2",
      expect.anything(),
    );
  });
  it("keeps HTTP and malformed-record failures retryable", async () => {
    const { academicTreeSource } =
      await import("../src/modules/inspire/academicTreeDataService");
    mocks.fetch
      .mockResolvedValueOnce({ ok: false, status: 502 })
      .mockResolvedValueOnce(response({ hits: {} }))
      .mockResolvedValueOnce(response(row("3")));
    await expect(academicTreeSource.profile("3", signal())).rejects.toThrow(
      "502",
    );
    await expect(academicTreeSource.profile("3", signal())).rejects.toThrow(
      "Invalid author",
    );
    expect(mocks.set).not.toHaveBeenCalled();
    expect((await academicTreeSource.profile("3", signal())).recid).toBe("3");
  });
  it("encodes the documented students query, pages it and rejects incomplete pages", async () => {
    const { academicTreeSource } =
      await import("../src/modules/inspire/academicTreeDataService");
    mocks.fetch
      .mockResolvedValueOnce(
        response({
          hits: {
            hits: Array.from({ length: 50 }, (_, i) => row(String(50 + i))),
            total: 51,
          },
        }),
      )
      .mockResolvedValueOnce(response({ hits: { hits: [], total: 51 } }));
    expect((await academicTreeSource.students("4", 1, signal())).hasMore).toBe(
      true,
    );
    const url = new URL(mocks.fetch.mock.calls[0][0]);
    expect(url.searchParams.get("q")).toBe("advisors.record.$ref:4");
    expect(url.searchParams.get("size")).toBe("50");
    await expect(academicTreeSource.students("4", 2, signal())).rejects.toThrow(
      "Incomplete",
    );
  });
  it("does not resolve an ambiguous name or expose hidden advisors", async () => {
    const { searchAcademicAuthors } =
      await import("../src/modules/inspire/academicTreeDataService");
    mocks.fetch.mockResolvedValue(
      response({
        hits: {
          total: 2,
          hits: [
            {
              id: "6",
              metadata: {
                name: { value: "Same" },
                advisors: [
                  { name: "Private", hidden: true },
                  { name: "Public", degree_type: "other" },
                ],
              },
            },
            { id: "7", metadata: { name: { value: "Same" } } },
          ],
        },
      }),
    );
    const results = await searchAcademicAuthors("Same", signal());
    expect(results.map((p) => p.recid)).toEqual(["6", "7"]);
    expect(results[0].advisors).toEqual([
      { name: "Public", degreeType: "other", recid: undefined },
    ]);
  });
  it("loads 24 empty second-generation branches in two unions and reuses individual pages", async () => {
    const { buildAcademicTree } =
      await import("../src/modules/inspire/academicTreeService");
    const { createAcademicTreeSession, academicTreeSource } =
      await import("../src/modules/inspire/academicTreeDataService");
    const ids = Array.from({ length: 24 }, (_, i) => String(i + 2));
    mocks.fetch
      .mockResolvedValueOnce(search(ids.map((id) => student(id, advisor("1")))))
      .mockResolvedValue(search([]));
    const visit = () =>
      buildAcademicTree(
        { recid: "1", name: "Root" },
        {
          upDepth: 0,
          downDepth: 2,
          signal: signal(),
          maxNodes: 100,
          source: createAcademicTreeSession(),
        },
      );
    const graph = await visit();
    expect(graph.empty.down).toEqual(ids);
    expect(graph.edges).toHaveLength(24);
    expect(mocks.fetch.mock.calls.map(([url]) => query(url))).toEqual([
      "advisors.record.$ref:1",
      `advisors.record.$ref:(${ids.slice(0, 12).join(" OR ")})`,
      `advisors.record.$ref:(${ids.slice(12).join(" OR ")})`,
    ]);
    expect(await visit()).toEqual(graph);
    await academicTreeSource.students("25", 1, signal());
    expect(mocks.fetch).toHaveBeenCalledTimes(3);
  });
  it("partitions shared students by public advisor ID and keeps every qualification", async () => {
    const { academicTreeSource } =
      await import("../src/modules/inspire/academicTreeDataService");
    const shared = student(
      "6",
      advisor("2"),
      advisor("2", "master"),
      advisor("3"),
      { name: "Unlinked" },
    );
    mocks.fetch.mockResolvedValue(
      search([shared], { relation: "eq", value: 1 }),
    );
    const pages = await academicTreeSource.studentsBatch!(
      ["2", "3", "4"],
      signal(),
    );
    expect(pages.get("2")?.total).toBe(1);
    expect(pages.get("3")).toEqual(pages.get("2"));
    expect(pages.get("4")).toEqual({ profiles: [], total: 0, hasMore: false });
    expect(
      pages.get("2")?.profiles[0].advisors?.map((a) => [a.recid, a.degreeType]),
    ).toEqual([
      ["2", "phd"],
      ["2", "master"],
      ["3", "phd"],
      [undefined, undefined],
    ]);
    expect((await academicTreeSource.profile("6", signal())).name).toBe(
      "Author 6",
    );
    expect(mocks.fetch).toHaveBeenCalledTimes(1);
  });
  it.each([
    [
      "partly hidden",
      search([student("4", advisor("2"), advisor("3", "phd", true))]),
    ],
    ["truncated", search([student("4", advisor("2"))], 2)],
    ["lower bound", search([], { value: 0, relation: "gte" })],
    [
      "duplicate",
      search([student("4", advisor("2")), student("4", advisor("3"))]),
    ],
    ["malformed", search([student("4", advisor("2")), {}])],
    ["unrelated", search([student("4", advisor("9"))])],
    ["timeout", response({ timed_out: true, hits: { total: 0, hits: [] } })],
  ])("does not cache or split a %s union", async (_, result) => {
    const { createAcademicTreeSession } =
      await import("../src/modules/inspire/academicTreeDataService");
    const source = createAcademicTreeSession();
    mocks.fetch.mockResolvedValue(result);
    const pages = await source.studentsBatch!(["2", "3"], signal());
    expect(pages.size).toBe(0);
    expect(source.hasStudentsPage!("2", 1)).toBe(false);
    expect(mocks.set).not.toHaveBeenCalled();
  });
  it("falls back to individual pagination when a union spans multiple pages", async () => {
    const { buildAcademicTree } =
      await import("../src/modules/inspire/academicTreeService");
    const { createAcademicTreeSession } =
      await import("../src/modules/inspire/academicTreeDataService");
    const first = Array.from({ length: 50 }, (_, i) =>
      student(String(i + 4), advisor("2")),
    );
    mocks.fetch.mockImplementation(async (url: string) => {
      const q = query(url);
      if (q === "advisors.record.$ref:1")
        return search([student("2", advisor("1")), student("3", advisor("1"))]);
      if (q === "advisors.record.$ref:(2 OR 3)") return search(first, 51);
      if (q === "advisors.record.$ref:2")
        return search(
          url.endsWith("page=1") ? first : [student("54", advisor("2"))],
          51,
        );
      return search([]);
    });
    const graph = await buildAcademicTree(
      { recid: "1", name: "Root" },
      {
        upDepth: 0,
        downDepth: 2,
        maxNodes: 100,
        signal: signal(),
        source: createAcademicTreeSession(),
      },
    );
    expect(graph.nodes).toHaveLength(54);
    expect(graph.empty.down).toEqual(["3"]);
    expect(graph.failures).toEqual([]);
    expect(mocks.fetch).toHaveBeenCalledTimes(5);
  });
  it("keeps pagination when the memory cache leaves just one advisor to fetch", async () => {
    const { academicTreeSource } =
      await import("../src/modules/inspire/academicTreeDataService");
    const first = Array.from({ length: 50 }, (_, i) =>
      student(String(i + 4), advisor("3")),
    );
    mocks.fetch
      .mockResolvedValueOnce(search([]))
      .mockResolvedValueOnce(search(first, 51));
    await academicTreeSource.students("2", 1, signal());
    const pages = await academicTreeSource.studentsBatch!(["2", "3"], signal());
    expect(pages.get("2")?.total).toBe(0);
    expect(pages.get("3")?.hasMore).toBe(true);
    await academicTreeSource.students("3", 1, signal());
    expect(mocks.fetch).toHaveBeenCalledTimes(2);
  });
  it("retains disk hits on a failed batch and retries only missing IDs", async () => {
    const { createAcademicTreeSession } =
      await import("../src/modules/inspire/academicTreeDataService");
    const source = createAcademicTreeSession();
    const empty = { profiles: [], total: 0, hasMore: false };
    mocks.get.mockImplementation(async (_, key) =>
      key === "v4-students-2-1"
        ? { data: { data: empty, at: Date.now() } }
        : null,
    );
    mocks.fetch
      .mockResolvedValueOnce({ ok: false, status: 429 })
      .mockResolvedValue(search([]));
    const load = () => source.studentsBatch!(["2", "3", "4"], signal());
    const failed = await load();
    expect(failed.get("2")).toEqual(empty);
    expect(failed.get("3")).toBeNull();
    expect(failed.get("4")).toBeNull();
    expect(mocks.fetch).toHaveBeenCalledTimes(1);
    expect(source.hasStudentsPage!("3", 1)).toBe(false);
    expect((await load()).get("3")).toEqual(empty);
    await load();
    expect(mocks.fetch.mock.calls.map(([url]) => query(url))).toEqual([
      "advisors.record.$ref:(3 OR 4)",
      "advisors.record.$ref:(3 OR 4)",
    ]);
  });
  it("does not fan out after a failed refresh and keeps successful requests on retry", async () => {
    const { buildAcademicTree } =
      await import("../src/modules/inspire/academicTreeService");
    const { createAcademicTreeSession } =
      await import("../src/modules/inspire/academicTreeDataService");
    const source = createAcademicTreeSession(true);
    mocks.fetch
      .mockResolvedValueOnce(
        search([student("2", advisor("1")), student("3", advisor("1"))]),
      )
      .mockResolvedValueOnce({ ok: false, status: 503 })
      .mockResolvedValue(search([]));
    const visit = () =>
      buildAcademicTree(
        { recid: "1", name: "Root" },
        {
          upDepth: 0,
          downDepth: 2,
          maxNodes: 100,
          source,
          signal: signal(),
        },
      );
    const first = await visit();
    expect(first.empty.down).toEqual([]);
    expect(first.failures).toEqual([
      { id: "2", direction: "down" },
      { id: "3", direction: "down" },
    ]);
    expect(mocks.fetch).toHaveBeenCalledTimes(2);
    expect((await visit()).failures).toEqual([]);
    expect(mocks.get).not.toHaveBeenCalled();
    expect(mocks.fetch).toHaveBeenCalledTimes(3);
    expect(
      mocks.fetch.mock.calls.every(([, o]) => o.cache === "no-store"),
    ).toBe(true);
  });
  it("discards a stopped batch even if the response finishes decoding later", async () => {
    const { createAcademicTreeSession } =
      await import("../src/modules/inspire/academicTreeDataService");
    const source = createAcademicTreeSession();
    const stop = new AbortController();
    mocks.fetch.mockResolvedValue({
      ok: true,
      json: async () => {
        stop.abort();
        return { hits: { total: 1, hits: [student("4", advisor("2"))] } };
      },
    });
    await expect(
      source.studentsBatch!(["2", "3"], stop.signal),
    ).rejects.toMatchObject({ name: "AbortError" });
    expect(source.hasStudentsPage!("2", 1)).toBe(false);
    expect(mocks.set).not.toHaveBeenCalled();
  });
  it("combines 26 boundary profiles in three requests, retrying only missing IDs on refresh", async () => {
    const { buildAcademicTree } =
      await import("../src/modules/inspire/academicTreeService");
    const { createAcademicTreeSession } =
      await import("../src/modules/inspire/academicTreeDataService");
    const ids = Array.from({ length: 26 }, (_, i) => String(i + 2));
    const source = createAcademicTreeSession(true);
    const root = {
      recid: "1",
      name: "Root",
      advisors: ids.map((recid) => ({ recid, name: "Mentor" })),
    };
    mocks.fetch.mockImplementation(async (url: string) => {
      if (url.endsWith("/authors/4")) return response(row("4"));
      const list = query(url)!.match(/\d+/g)!;
      return search(list.filter((id) => id !== "4").map(row));
    });
    const visit = () =>
      buildAcademicTree(root, {
        source,
        signal: signal(),
        upDepth: 1,
        downDepth: 0,
        maxNodes: 100,
        hydrateProfiles: true,
      });
    const initial = await visit();
    expect(initial.profileFailures).toEqual(["4"]);
    expect(mocks.fetch).toHaveBeenCalledTimes(3);
    const retry = await visit();
    expect(retry.profileFailures).toEqual([]);
    expect(retry.nodes.find((n) => n.id === "4")?.name).toBe("Author 4");
    expect(mocks.fetch).toHaveBeenCalledTimes(4);
    expect(
      mocks.fetch.mock.calls.every(([, o]) => o.cache === "no-store"),
    ).toBe(true);
    expect(mocks.get).not.toHaveBeenCalled();
  });
  it("does not report a branch with only hidden reverse links as an empty result", async () => {
    const { buildAcademicTree } =
      await import("../src/modules/inspire/academicTreeService");
    mocks.fetch.mockResolvedValue(
      search([student("3", advisor("1", "phd", true))]),
    );
    const g = await buildAcademicTree(
      { recid: "1", name: "Advisor" },
      { upDepth: 0, downDepth: 1, maxNodes: 10, signal: signal() },
    );
    expect(g.empty.down).toEqual([]);
    expect(g.edges).toEqual([]);
  });
  it("forced refresh bypasses memory and disk, updates caches, and resumes successful requests without refetching", async () => {
    const { academicTreeSource, createAcademicTreeSession } =
      await import("../src/modules/inspire/academicTreeDataService");
    mocks.get.mockResolvedValue({
      data: {
        profile: { recid: "1", name: "Old", profileVersion: 3, positions: [] },
        fetchedAt: Date.now(),
      },
    });
    expect((await academicTreeSource.profile("1", signal())).name).toBe("Old");
    mocks.get.mockClear();
    mocks.fetch
      .mockResolvedValueOnce(response(row("1")))
      .mockResolvedValueOnce({ ok: false, status: 503 })
      .mockResolvedValueOnce(response({ hits: { hits: [], total: 0 } }));
    const session = createAcademicTreeSession(true);
    expect((await session.profile("1", signal())).name).toBe("Author 1");
    await expect(session.students("1", 1, signal())).rejects.toThrow("503");
    await session.profile("1", signal());
    await session.students("1", 1, signal());
    expect(mocks.fetch).toHaveBeenCalledTimes(3);
    expect(mocks.get).not.toHaveBeenCalled();
    expect(
      mocks.fetch.mock.calls.every(
        ([, options]) => options.cache === "no-store",
      ),
    ).toBe(true);
    expect((await academicTreeSource.profile("1", signal())).name).toBe(
      "Author 1",
    );
    expect(mocks.set).toHaveBeenCalledTimes(2);
    const nextRefresh = createAcademicTreeSession(true);
    mocks.fetch.mockResolvedValueOnce(response(row("1")));
    await nextRefresh.profile("1", signal());
    expect(mocks.fetch).toHaveBeenCalledTimes(4);
  });
  it("never labels historical positions current and retains multiple explicitly current affiliations", async () => {
    const { academicTreeSource } =
      await import("../src/modules/inspire/academicTreeDataService");
    mocks.fetch.mockResolvedValueOnce(
      response({
        ...row("10"),
        metadata: {
          name: { value: "Former" },
          positions: [{ institution: "Former Institute", current: false }],
        },
      }),
    );
    expect(
      (await academicTreeSource.profile("10", signal())).currentPosition,
    ).toBeUndefined();
    mocks.fetch.mockResolvedValueOnce(
      response({
        ...row("11"),
        metadata: {
          name: { value: "Current" },
          positions: [
            { institution: "Old" },
            { institution: "Institute A", current: true },
            { institution: "Institute B", current: true },
          ],
        },
      }),
    );
    expect(
      (await academicTreeSource.profile("11", signal())).currentPosition
        ?.institution,
    ).toBe("Institute A; Institute B");
  });
  it("rejects cancellation before cache access and after a late response", async () => {
    const { academicTreeSource } =
      await import("../src/modules/inspire/academicTreeDataService");
    const controller = new AbortController();
    controller.abort();
    await expect(
      academicTreeSource.profile("8", controller.signal),
    ).rejects.toMatchObject({ name: "AbortError" });
    expect(mocks.get).not.toHaveBeenCalled();
    const later = new AbortController();
    mocks.fetch.mockImplementation(async () => {
      later.abort();
      return response(row("9"));
    });
    await expect(
      academicTreeSource.profile("9", later.signal),
    ).rejects.toMatchObject({ name: "AbortError" });
    expect(mocks.set).not.toHaveBeenCalled();
  });
});
