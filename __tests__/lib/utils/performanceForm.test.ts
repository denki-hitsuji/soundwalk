import { parsePerformanceForm, validatePerformanceForm } from "@/lib/utils/performanceForm";

it("normalizes blank values and trims title", () => {
  expect(parsePerformanceForm({ title: "  ライブ  ", customer_charge_yen: "", set_minutes: "", open_time: "" })).toMatchObject({ title: "ライブ", customer_charge_yen: null, set_minutes: null, open_time: null });
});
it.each([0, 1000000, "0", "1000000"])("accepts charge %s", customer_charge_yen => expect(validatePerformanceForm({ customer_charge_yen }).valid).toBe(true));
it.each([-1, 1000001, 1.5, "1e3", " ", NaN, Infinity])("rejects charge %s", customer_charge_yen => expect(validatePerformanceForm({ customer_charge_yen }).errors.customer_charge_yen).toBeTruthy());
it.each([1, 600, "1", "600"])("accepts minutes %s", set_minutes => expect(validatePerformanceForm({ set_minutes }).valid).toBe(true));
it.each([0, 601, 1.5, "-1"])("rejects minutes %s", set_minutes => expect(validatePerformanceForm({ set_minutes }).errors.set_minutes).toBeTruthy());
it.each(["00:00", "23:59"])("accepts time %s", open_time => expect(validatePerformanceForm({ open_time }).valid).toBe(true));
it.each(["24:00", "12:60", "1:00", "12:00:00"])("rejects time %s", set_start_time => expect(validatePerformanceForm({ set_start_time }).errors.set_start_time).toBeTruthy());
it("matches existing time order, overnight rule and wording", () => {
  expect(validatePerformanceForm({ open_time: "19:00", start_time: "18:00" }).errors.start_time).toBe("開演時間は、開場時間以降にしてください");
  expect(validatePerformanceForm({ open_time: "23:00", start_time: "06:00" }).valid).toBe(true);
  expect(validatePerformanceForm({ open_time: "23:00", start_time: "06:01" }).valid).toBe(false);
  expect(validatePerformanceForm({ open_time: "18:00", start_time: "18:00" }).valid).toBe(true);
  expect(validatePerformanceForm({ load_in_time: "19:00", open_time: "18:00" }).errors.load_in_time).toBeTruthy();
});
it("limits title to 100 Unicode characters like PostgreSQL char_length", () => {
  expect(validatePerformanceForm({ title: "😀".repeat(100) }).valid).toBe(true);
  expect(() => parsePerformanceForm({ title: "あ".repeat(101) })).toThrow("100文字");
});
