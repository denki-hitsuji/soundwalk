import { requestCalendarToken } from "@/lib/auth/calendar.client";

it("selects a separate Google account and only requests Calendar read access", async () => {
  process.env.NEXT_PUBLIC_GOOGLE_CALENDAR_CLIENT_ID = "calendar-client";
  const requestAccessToken = jest.fn();
  const initTokenClient = jest.fn(() => ({ requestAccessToken }));
  Object.assign(window, { google: { accounts: { oauth2: { initTokenClient } } } });
  const result = requestCalendarToken();
  const config = (initTokenClient.mock.calls as unknown as [{ callback: (r: object) => void }][])[0][0];
  expect(config).toMatchObject({ client_id: "calendar-client", scope: "https://www.googleapis.com/auth/calendar.events.readonly", include_granted_scopes: false });
  expect(requestAccessToken).toHaveBeenCalledWith({ prompt: "select_account" });
  config.callback({ access_token: "calendar-token", expires_in: 3600 });
  await expect(result).resolves.toMatchObject({ token: "calendar-token" });
});
