import { act, renderHook } from "@testing-library/react";
import { useActFilter, actFilterStorageKey } from "@/lib/hooks/useActFilter";
const mockReplace = jest.fn();
let mockParams = new URLSearchParams();
jest.mock("next/navigation", () => ({ useRouter: () => ({ replace: mockReplace }), useSearchParams: () => mockParams, usePathname: () => "/list" }));
const acts = [{ id: "a" }, { id: "b" }];
beforeEach(() => { localStorage.clear(); mockParams = new URLSearchParams(); jest.clearAllMocks(); });
it.each([
  ["a", "b", "a"], [null, "b", "b"], [null, null, null],
  ["deleted", "b", null], [null, "deleted", null], ["", "b", null],
])("query=%s storage=%s selects %s", (query, saved, expected) => {
  if (query !== null) mockParams.set("actId", query);
  if (saved) localStorage.setItem(actFilterStorageKey("u"), saved);
  const { result } = renderHook(() => useActFilter("u", acts));
  expect(result.current).toMatchObject({ actId: expected, isReady: true });
  expect(localStorage.getItem(actFilterStorageKey("u"))).toBe(expected);
});
it("updates selection, storage and URL while retaining other queries", () => {
  mockParams = new URLSearchParams("month=2026-12&mode=x");
  const { result, rerender } = renderHook(() => useActFilter("u", [...acts]));
  act(() => result.current.setActId("b"));
  rerender();
  expect(result.current.actId).toBe("b");
  expect(mockReplace).toHaveBeenLastCalledWith("/list?month=2026-12&mode=x&actId=b", { scroll: false });
  expect(localStorage.getItem(actFilterStorageKey("u"))).toBe("b");
  mockParams.set("actId", "b"); rerender();
  act(() => result.current.setActId(null));
  expect(result.current.actId).toBeNull();
  expect(localStorage.getItem(actFilterStorageKey("u"))).toBeNull();
  expect(mockReplace).toHaveBeenLastCalledWith("/list?month=2026-12&mode=x", { scroll: false });
});
it("isolates users, responds to URL navigation and removes deleted acts", () => {
  localStorage.setItem(actFilterStorageKey("other"), "b");
  const { result, rerender } = renderHook(({ userId, list }) => useActFilter(userId, list), { initialProps: { userId: "u", list: acts } });
  expect(result.current.actId).toBeNull();
  rerender({ userId: "other", list: acts });
  expect(result.current.actId).toBe("b");
  mockParams.set("actId", "a"); rerender({ userId: "other", list: acts });
  expect(result.current.actId).toBe("a");
  rerender({ userId: "other", list: [{ id: "b" }] });
  expect(result.current.actId).toBeNull();
});
it("survives unavailable storage", () => {
  const get = jest.spyOn(Storage.prototype, "getItem").mockImplementation(() => { throw new Error("blocked"); });
  const set = jest.spyOn(Storage.prototype, "setItem").mockImplementation(() => { throw new Error("blocked"); });
  const remove = jest.spyOn(Storage.prototype, "removeItem").mockImplementation(() => { throw new Error("blocked"); });
  const { result } = renderHook(() => useActFilter("u", acts));
  act(() => result.current.setActId("b"));
  expect(result.current.actId).toBe("b");
  act(() => result.current.setActId(null));
  expect(result.current.actId).toBeNull();
  get.mockRestore(); set.mockRestore(); remove.mockRestore();
});
it("remembers selection across mounted screens", () => {
  const first = renderHook(() => useActFilter("u", acts));
  act(() => first.result.current.setActId("a")); first.unmount();
  const second = renderHook(() => useActFilter("u", acts));
  expect(second.result.current.actId).toBe("a");
});
it("starts with the same all/not-ready state before reading storage after mount", () => {
  localStorage.setItem(actFilterStorageKey("u"), "b");
  const renders: { actId: string | null; isReady: boolean }[] = [];
  renderHook(() => {
    const filter = useActFilter("u", acts);
    renders.push({ actId: filter.actId, isReady: filter.isReady });
    return filter;
  });
  expect(renders[0]).toEqual({ actId: null, isReady: false });
  expect(renders.at(-1)).toEqual({ actId: "b", isReady: true });
});
