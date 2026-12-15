import { fireEvent, render, screen } from "@testing-library/react";
import { ActFilterBar } from "@/components/acts/ActFilterBar";
import { buildActColorMap } from "@/lib/utils/actColors";
const acts = [{ id: "a", name: "ソロ" }, { id: "b", name: "バンド" }];
it.each([0, 1])("hides for %s acts", count => {
  const { container } = render(<ActFilterBar acts={acts.slice(0, count)} selectedActId={null} onChange={jest.fn()} colors={buildActColorMap(acts)} />);
  expect(container).toBeEmptyDOMElement();
});
it("marks selection and supports act/all clicks", () => {
  const onChange = jest.fn();
  render(<ActFilterBar acts={acts} selectedActId="a" onChange={onChange} colors={buildActColorMap(acts)} />);
  expect(screen.getByRole("group", { name: "名義で絞り込み" })).toBeInTheDocument();
  expect(screen.getByRole("button", { name: "ソロ" })).toHaveAttribute("aria-pressed", "true");
  expect(screen.getByRole("button", { name: "バンド" })).toHaveAttribute("aria-pressed", "false");
  fireEvent.click(screen.getByText("バンド")); expect(onChange).toHaveBeenLastCalledWith("b");
  fireEvent.click(screen.getByText("すべて")); expect(onChange).toHaveBeenLastCalledWith(null);
});
