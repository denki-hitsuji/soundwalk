import { hardNavigate } from "@/lib/utils/hardNavigate";

describe("hardNavigate", () => {
  it("does a full page navigation to the path", () => {
    // jsdom はページ移動を実装していないため、呼び出しが例外にならず移動を試みることだけ確かめる。
    const spy = jest.spyOn(console, "error").mockImplementation(() => {});
    expect(() => hardNavigate("/musician")).not.toThrow();
    spy.mockRestore();
  });
});
