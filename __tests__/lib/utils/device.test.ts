import { isMobileDevice, isMobileUserAgent } from "@/lib/utils/device";

const iphone = "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148 Safari/604.1";
const android = "Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 Chrome/130 Mobile Safari/537.36";
const mac = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 Version/17.0 Safari/605.1.15";
const windows = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/130 Safari/537.36";

it("detects iOS and Android user agents", () => {
  expect(isMobileUserAgent(iphone)).toBe(true);
  expect(isMobileUserAgent(android)).toBe(true);
  expect(isMobileUserAgent(mac)).toBe(false);
  expect(isMobileUserAgent(windows)).toBe(false);
});
it("treats a touch-capable Macintosh UA as iPadOS", () => {
  expect(isMobileDevice(mac, 5)).toBe(true);
  expect(isMobileDevice(mac, 0)).toBe(false);
  expect(isMobileDevice(windows, 10)).toBe(false);
  expect(isMobileDevice(iphone, 5)).toBe(true);
});
