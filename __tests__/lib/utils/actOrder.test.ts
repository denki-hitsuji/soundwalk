import { moveActInSection, orderActJourneys } from "@/lib/utils/actOrder";
const acts = Object.freeze(["o1", "m1", "o2", "m2"].map(id => Object.freeze({ id })));
it.each([
  ["o1", "down", ["o2", "m1", "o1", "m2"]],
  ["o2", "up", ["o2", "m1", "o1", "m2"]],
  ["o1", "up", ["o1", "m1", "o2", "m2"]],
  ["o2", "down", ["o1", "m1", "o2", "m2"]],
  ["missing", "up", ["o1", "m1", "o2", "m2"]],
] as const)("moves %s %s only within its section", (id, direction, expected) => {
  expect(moveActInSection(acts, ["o1", "o2"], id, direction)).toEqual(expected);
  expect(acts.map(a => a.id)).toEqual(["o1", "m1", "o2", "m2"]);
});
it("moves members, ignores other sections and handles empty/single sections", () => {
  expect(moveActInSection(acts, ["m1", "m2"], "m2", "up")).toEqual(["o1", "m2", "o2", "m1"]);
  expect(moveActInSection(acts, ["m1"], "m1", "down")).toEqual(acts.map(a => a.id));
  expect(moveActInSection(acts, ["m1"], "o1", "down")).toEqual(acts.map(a => a.id));
  expect(moveActInSection([], [], "x", "up")).toEqual([]);
});
it("orders history by current acts and retains missing acts at the end", () => {
  const journeys = Object.freeze([{ actId: null }, { actId: "m2" }, { actId: "deleted" }, { actId: "o1" }]);
  expect(orderActJourneys(journeys, acts).map(a => a.actId)).toEqual(["o1", "m2", null, "deleted"]);
  expect(journeys[0].actId).toBeNull();
});
