import { countXLength } from "@/lib/utils/xLength";

it.each([
  ["", 0], ["Hello!\n", 7], ["日本語", 6], ["😀", 2],
  ["https://example.com/long/path", 23], ["http://a.co", 23],
  ["A日本 https://example.com\nhttp://a.co", 53],
])("counts %s as %i", (text, expected) => {
  expect(countXLength(text)).toBe(expected);
});
it.each([0x0000, 0x10ff, 0x2000, 0x200d, 0x2010, 0x201f, 0x2032, 0x2037])("counts single-weight range boundary %i", point => {
  expect(countXLength(String.fromCodePoint(point))).toBe(1);
});
it.each([0x1100, 0x1fff, 0x200e, 0x200f, 0x2020, 0x2031, 0x2038])("counts double-weight range boundary %i", point => {
  expect(countXLength(String.fromCodePoint(point))).toBe(2);
});
