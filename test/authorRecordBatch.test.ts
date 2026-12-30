import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  clearAuthorRecordCache,
  fetchAuthorRecord,
  fetchAuthorRecordBatch,
} from "../src/modules/inspire/authorProfileRecords";
import { AUTHOR_PROFILE_VERSION } from "../src/modules/inspire/authorProfileParser";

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
const row = (id: string, name = `Author ${id}`) => ({
  id,
  metadata: { name: { value: name }, control_number: Number(id) },
});
const response = (data: unknown) => ({ ok: true, json: async () => data });
const search = (...rows: unknown[]) =>
  response({ hits: { total: rows.length, hits: rows } });
function deferRequest() {
  let complete!: (r: unknown) => void;
  mocks.fetch.mockImplementationOnce(
    () =>
      new Promise((resolve) => {
        complete = resolve;
      }),
  );
  return (r: unknown) => complete(r);
}
beforeEach(() => {
  clearAuthorRecordCache();
  vi.resetAllMocks();
  mocks.get.mockResolvedValue(null);
  mocks.set.mockResolvedValue(undefined);
});

describe("batched author profiles", () => {
  it("performs one full-record search for twelve IDs and shares its cache with the sidebar", async () => {
    const ids = Array.from({ length: 12 }, (_, i) => String(i + 1));
    mocks.fetch.mockResolvedValueOnce(
      response({
        hits: {
          total: { value: 12, relation: "eq" },
          hits: [...ids].reverse().map((id) => row(id)),
        },
      }),
    );
    const records = await fetchAuthorRecordBatch([...ids, "1"], signal());
    expect([...records.keys()]).toEqual(ids);
    expect(records.get("1")?.name).toBe("Author 1");
    const url = new URL(mocks.fetch.mock.calls[0][0]);
    expect(url.pathname).toBe("/api/authors");
    expect(url.searchParams.get("size")).toBe("12");
    expect(url.searchParams.get("q")).toBe(
      `control_number:(${ids.join(" OR ")})`,
    );
    expect(url.searchParams.has("fields")).toBe(false);
    expect(await fetchAuthorRecord("1")).toBe(records.get("1"));
    expect(await fetchAuthorRecordBatch(ids, signal())).toEqual(records);
    expect(mocks.fetch).toHaveBeenCalledTimes(1);
    expect(mocks.get).toHaveBeenCalledTimes(12);
    expect(mocks.set).toHaveBeenCalledTimes(12);
  });

  it("checks disk then requests the sole remaining author by ID", async () => {
    mocks.get.mockResolvedValueOnce({
      data: {
        profile: {
          recid: "1",
          name: "Cached",
          profileVersion: AUTHOR_PROFILE_VERSION,
        },
        fetchedAt: Date.now(),
      },
    });
    mocks.fetch.mockResolvedValueOnce(response(row("2")));
    const records = await fetchAuthorRecordBatch(["1", "2"], signal());
    expect(records.get("1")?.name).toBe("Cached");
    expect(records.get("2")?.name).toBe("Author 2");
    expect(mocks.fetch).toHaveBeenCalledWith(
      "https://inspirehep.net/api/authors/2",
      { signal: expect.anything() },
    );
    expect(mocks.set).toHaveBeenCalledTimes(1);
  });

  it("rejects invalid and oversized batches before any cache lookup", async () => {
    await expect(
      fetchAuthorRecordBatch(["1", "2 OR 3"], signal()),
    ).rejects.toThrow();
    await expect(
      fetchAuthorRecordBatch(
        Array.from({ length: 13 }, (_, i) => String(i)),
        signal(),
      ),
    ).rejects.toThrow();
    expect((await fetchAuthorRecordBatch([], signal())).size).toBe(0);
    expect(mocks.get).not.toHaveBeenCalled();
    expect(mocks.fetch).not.toHaveBeenCalled();
  });

  it("retains genuine hits of an exact search and allows retry of missing IDs", async () => {
    mocks.fetch
      .mockResolvedValueOnce(search(row("2")))
      .mockResolvedValueOnce(response(row("1")));
    expect([
      ...(await fetchAuthorRecordBatch(["1", "2"], signal())).keys(),
    ]).toEqual(["2"]);
    expect((await fetchAuthorRecord("1")).name).toBe("Author 1");
    expect(mocks.fetch).toHaveBeenCalledTimes(2);
  });

  it.each([
    ["HTTP error", { ok: false, status: 503 }],
    ["unexpected ID", search(row("1"), row("3"))],
    ["duplicate", search(row("1"), row("1"))],
    [
      "conflicting ID",
      search(row("1"), { ...row("2"), metadata: row("3").metadata }),
    ],
    ["truncated", response({ hits: { hits: [row("1")], total: 2 } })],
    [
      "lower bound",
      response({
        hits: { hits: [row("1")], total: { relation: "gte", value: 1 } },
      }),
    ],
    [
      "timed out",
      response({ timed_out: true, hits: { hits: [row("1")], total: 1 } }),
    ],
    [
      "failed shard",
      response({
        _shards: { failed: 1 },
        hits: { hits: [row("1")], total: 1 },
      }),
    ],
    ["invalid author", search(row("1"), { id: "2", metadata: {} })],
  ])(
    "does not cache any records from a suspect search (%s)",
    async (_, result) => {
      mocks.fetch.mockResolvedValueOnce(result);
      expect((await fetchAuthorRecordBatch(["1", "2"], signal())).size).toBe(0);
      expect(mocks.set).not.toHaveBeenCalled();
      mocks.fetch.mockResolvedValueOnce(search(row("1"), row("2")));
      expect((await fetchAuthorRecordBatch(["1", "2"], signal())).size).toBe(2);
      expect(mocks.fetch).toHaveBeenCalledTimes(2);
    },
  );

  it("a slow batch cannot overwrite a newer refresh for one author", async () => {
    const finish = deferRequest();
    const batch = fetchAuthorRecordBatch(["1", "2"], signal());
    await vi.waitFor(() => expect(mocks.fetch).toHaveBeenCalledTimes(1));
    mocks.fetch.mockResolvedValueOnce(response(row("1", "New")));
    await fetchAuthorRecord("1", signal(), true);
    finish(search(row("1", "Old"), row("2")));
    expect((await batch).get("1")?.name).toBe("Old");
    expect((await fetchAuthorRecord("1")).name).toBe("New");
    expect((await fetchAuthorRecord("2")).name).toBe("Author 2");
    expect(mocks.set).toHaveBeenCalledTimes(2);
  });

  it("forced batches skip memory and disk and supersede a slow single-author lookup", async () => {
    mocks.fetch.mockResolvedValueOnce(response(row("2", "Cached")));
    await fetchAuthorRecord("2");
    const finish = deferRequest();
    const old = fetchAuthorRecord("1");
    await vi.waitFor(() => expect(mocks.fetch).toHaveBeenCalledTimes(2));
    mocks.get.mockClear();
    mocks.fetch.mockResolvedValueOnce(
      search(row("1", "New"), row("2", "Updated")),
    );
    await fetchAuthorRecordBatch(["1", "2"], signal(), true);
    expect(mocks.fetch.mock.calls[2][1].cache).toBe("no-store");
    finish(response(row("1", "Old")));
    await old;
    expect((await fetchAuthorRecord("1")).name).toBe("New");
    expect((await fetchAuthorRecord("2")).name).toBe("Updated");
    expect(mocks.get).not.toHaveBeenCalled();
    expect(mocks.set).toHaveBeenCalledTimes(3);
  });

  it("cancelling a batch keeps just the profile still requested by the sidebar", async () => {
    const finish = deferRequest();
    const stop = new AbortController();
    const batch = fetchAuthorRecordBatch(["1", "2"], stop.signal);
    await vi.waitFor(() => expect(mocks.fetch).toHaveBeenCalledTimes(1));
    const pending = fetchAuthorRecord("2", signal());
    stop.abort();
    await expect(batch).rejects.toMatchObject({ name: "AbortError" });
    expect(mocks.fetch.mock.calls[0][1].signal.aborted).toBe(false);
    finish(search(row("1"), row("2")));
    expect((await pending).name).toBe("Author 2");
    expect(mocks.fetch).toHaveBeenCalledTimes(1);
    expect(mocks.set).toHaveBeenCalledTimes(1);
    expect(mocks.set.mock.calls[0][1]).toBe("v3:2");
  });

  it("aborts the transport when all consumers stop and ignores late results", async () => {
    const finish = deferRequest();
    const stop = new AbortController();
    const batch = fetchAuthorRecordBatch(["1", "2"], stop.signal);
    await vi.waitFor(() => expect(mocks.fetch).toHaveBeenCalledTimes(1));
    stop.abort();
    await expect(batch).rejects.toMatchObject({ name: "AbortError" });
    expect(mocks.fetch.mock.calls[0][1].signal.aborted).toBe(true);
    finish(search(row("1", "Old"), row("2")));
    mocks.fetch.mockResolvedValueOnce(response(row("1", "Retry")));
    expect((await fetchAuthorRecord("1")).name).toBe("Retry");
    expect(mocks.set).toHaveBeenCalledTimes(1);
  });
});
