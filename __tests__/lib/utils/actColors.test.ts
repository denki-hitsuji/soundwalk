import { buildActColorMap, getActColor } from "@/lib/utils/actColors";

it("assigns colors by stable keys without mutating input", () => {
  const acts = [{ id: "b" }, { id: "a" }];
  expect(buildActColorMap(acts)).toEqual(buildActColorMap([...acts].reverse()));
  expect(acts[0].id).toBe("b");
  expect(buildActColorMap([{ id: "a", created_at: "2026-02-01" }, { id: "b", created_at: "2026-01-01" }]).get("b")).toEqual(buildActColorMap(acts).get("a"));
});
it("wraps the palette and uses neutral colors for unknown or unset acts", () => {
  const colors = buildActColorMap(Array.from({ length: 20 }, (_, i) => ({ id: String(i).padStart(2, "0") })));
  expect(colors.size).toBe(20);
  expect(colors.get("00")).toEqual(colors.get("08"));
  expect(getActColor(colors, "unknown")).toEqual(getActColor(colors, null));
  expect(getActColor(colors).dot).toBe("bg-gray-500");
});
