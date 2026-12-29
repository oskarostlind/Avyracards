import { afterEach, describe, expect, it, vi } from "vitest";

import { reclaimPushOnResume, withTimeout } from "@/lib/push-client";

afterEach(() => vi.unstubAllGlobals());

describe("withTimeout", () => {
  it("går vidare när registreringshändelsen aldrig kommer", async () => {
    await expect(withTimeout(new Promise(() => {}), 5)).resolves.toBe(false);
    await expect(withTimeout(Promise.resolve(), 50)).resolves.toBe(true);
    await expect(withTimeout(Promise.reject(new Error("x")), 50)).rejects.toThrow("x");
  });
});

describe("reclaimPushOnResume", () => {
  it("skickar senaste token när appen blir synlig, med en enda lyssnare", () => {
    const fetchMock = vi.fn().mockResolvedValue({ ok: true });
    const doc = { visibilityState: "hidden", addEventListener: vi.fn() };
    vi.stubGlobal("fetch", fetchMock);
    vi.stubGlobal("document", doc);

    reclaimPushOnResume("gammal");
    reclaimPushOnResume("ny");
    expect(doc.addEventListener).toHaveBeenCalledTimes(1);
    const onChange = doc.addEventListener.mock.calls[0][1] as () => void;

    onChange();
    expect(fetchMock).not.toHaveBeenCalled();

    doc.visibilityState = "visible";
    onChange();
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(JSON.parse(fetchMock.mock.calls[0][1].body)).toEqual({ token: "ny" });
  });
});
