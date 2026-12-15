import { render, screen, fireEvent } from "@testing-library/react";
import { InlinePerformanceForm } from "@/components/calendar/InlinePerformanceForm";
import type { ActRow } from "@/lib/utils/acts";
let mockParams = new URLSearchParams();
jest.mock("next/navigation", () => ({ useSearchParams: () => mockParams }));
jest.mock("@/lib/api/performancesAction", () => ({ upsertPerformance: jest.fn() }));
const acts = [{ id: "a1", name: "ソロ" }, { id: "a2", name: "バンド" }] as ActRow[];
beforeEach(() => { localStorage.clear(); mockParams = new URLSearchParams(); });
it.each([["a2", 2, "a2"], [null, 1, "a1"], [null, 2, ""], ["deleted", 2, ""]])("shares remembered and single act defaults %s %s", (previous, count, expected) => {
  if (previous) localStorage.setItem("soundwalk:last-performance-act:u", previous);
  const props = { userId: "u", date: "2026-12-20", myActs: acts.slice(0, Number(count)), onSaved: jest.fn(), onCancel: jest.fn() };
  const { rerender } = render(<InlinePerformanceForm {...props} />);
  expect(screen.getByRole("combobox")).toHaveValue(expected);
  fireEvent.change(screen.getByRole("combobox"), { target: { value: "a1" } });
  rerender(<InlinePerformanceForm {...props} myActs={[...props.myActs]} />);
  expect(screen.getByRole("combobox")).toHaveValue("a1");
});

it("gives a valid query act priority over the remembered act", () => {
  mockParams.set("actId", "a1");
  localStorage.setItem("soundwalk:last-performance-act:u", "a2");
  render(<InlinePerformanceForm userId="u" date="2026-12-20" myActs={acts} onSaved={jest.fn()} onCancel={jest.fn()} />);
  expect(screen.getByRole("combobox")).toHaveValue("a1");
});
