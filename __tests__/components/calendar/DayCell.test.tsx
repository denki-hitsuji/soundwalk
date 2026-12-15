import { render, screen } from "@testing-library/react";
import { DayCell } from "@/components/calendar/DayCell";
import { buildActColorMap } from "@/lib/utils/actColors";
import type { PerformanceWithActs } from "@/lib/db/performances";

it("keeps status backgrounds and exposes act names with colored marks, including unknown acts", () => {
  const performances = [
    { id: "p", act_id: "a", acts: [{ id: "a", name: "ソロ" }], event_title: "ワンマン", status: "confirmed" },
    { id: "q", act_id: null, acts: null, venue_name: "会場", status: "offered" },
  ] as unknown as PerformanceWithActs[];
  render(<DayCell day={{ date: "2026-12-15", dayNumber: 15, isCurrentMonth: true }} performances={performances} rehearsalCount={0} isSelected={false} onClick={jest.fn()} colors={buildActColorMap([{ id: "a" }])} />);
  expect(screen.getByText("ソロ：")).toHaveClass("sr-only");
  expect(screen.getByText("名義未設定：")).toHaveClass("sr-only");
  const solo = screen.getByTitle("ワンマン - ソロ");
  expect(solo).toHaveClass("bg-green-50");
  expect(solo.querySelector('[aria-hidden="true"]')).toHaveClass("bg-blue-700");
  const unknown = screen.getByTitle("会場 - 名義未設定");
  expect(unknown).toHaveClass("bg-blue-50");
  expect(unknown.querySelector('[aria-hidden="true"]')).toHaveClass("bg-gray-500");
  expect(screen.getByRole("button")).toHaveAccessibleName(/ソロ 名義未設定/);
});
