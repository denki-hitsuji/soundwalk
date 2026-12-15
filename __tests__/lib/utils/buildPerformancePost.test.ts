import { buildPerformancePost } from "@/lib/utils/buildPerformancePost";
import { toPerformanceRowPlain } from "@/lib/utils/performance";
import type { DetailsRow } from "@/lib/utils/acts";
import type { EventRow } from "@/lib/utils/events";
const performance = toPerformanceRowPlain({ id: "p", title: "ワンマン", event_date: "2026-12-20" });
const details: DetailsRow = { performance_id: "p", load_in_time: null, set_start_time: null, set_end_time: null, set_minutes: null, notes: null, customer_charge_yen: 2000, one_drink_required: true };
it("uses personal title and drink suffix", () => {
  const text = buildPerformancePost({ performance, act: null, event: null, details, attachments: [] });
  expect(text).toContain("【ライブ告知】ワンマン");
  expect(text).toContain("CHARGE 2000円 +1ドリンク");
});
it("preserves event headline and individual-post charge behavior", () => {
  const text = buildPerformancePost({ performance, act: null, event: { title: "企画", charge: 3000 } as EventRow, details, attachments: [] });
  expect(text).toContain("【ライブ告知】企画"); expect(text).toContain("CHARGE 2000円");
});
it("supports drink alone, zero charge and no drink", () => {
  expect(buildPerformancePost({ performance, act: null, event: null, details: { ...details, customer_charge_yen: null }, attachments: [] })).toContain("CHARGE +1ドリンク");
  const text = buildPerformancePost({ performance, act: null, event: null, details: { ...details, customer_charge_yen: 0, one_drink_required: false }, attachments: [] });
  expect(text).toContain("CHARGE 0円"); expect(text).not.toContain("ドリンク");
});
it.each([{ events: { title: "企画" } }, { events: [{ title: "企画" }] }, { event_title: "企画" }])("keeps calendar event titles from either query shape", row => {
  expect(toPerformanceRowPlain({ ...row, title: "個人" }).event_title).toBe("企画");
  expect(toPerformanceRowPlain({ title: "個人" }).event_title).toBe("個人");
});
