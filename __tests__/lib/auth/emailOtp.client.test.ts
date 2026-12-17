jest.mock("@/lib/supabase/client", () => ({
  supabase: { auth: { signInWithOtp: jest.fn(), verifyOtp: jest.fn() } },
}));

import {
  emailOtpErrorMessage,
  isValidOtp,
  normalizeOtp,
  sendEmailLoginCode,
  verifyEmailLoginCode,
} from "@/lib/auth/emailOtp.client";
import { supabase } from "@/lib/supabase/client";

const signInWithOtp = supabase.auth.signInWithOtp as jest.Mock;
const verifyOtp = supabase.auth.verifyOtp as jest.Mock;

describe("sendEmailLoginCode", () => {
  beforeEach(() => signInWithOtp.mockReset());

  it("sends a code to the trimmed, lowercased address with a sanitized next", async () => {
    signInWithOtp.mockResolvedValue({ data: {}, error: null });

    await expect(sendEmailLoginCode("  Foo@Example.COM ", "/invites/a b")).resolves.toEqual({ ok: true });

    expect(signInWithOtp).toHaveBeenCalledWith({
      email: "foo@example.com",
      options: {
        shouldCreateUser: true,
        emailRedirectTo: "http://localhost/auth/callback?next=%2Finvites%2Fa%20b",
      },
    });
  });

  it("falls back to the default next for an unsafe path", async () => {
    signInWithOtp.mockResolvedValue({ data: {}, error: null });
    await sendEmailLoginCode("a@b.jp", "//evil.example");
    expect(signInWithOtp.mock.calls[0][0].options.emailRedirectTo).toBe(
      "http://localhost/auth/callback?next=%2Fmusician"
    );
  });

  it("rejects a malformed address without calling Supabase", async () => {
    await expect(sendEmailLoginCode("not-an-email", "/")).resolves.toEqual({
      ok: false,
      message: "メールアドレスを確認してください",
    });
    expect(signInWithOtp).not.toHaveBeenCalled();
  });

  it("maps a rate limit to a Japanese message", async () => {
    signInWithOtp.mockResolvedValue({ data: {}, error: { code: "over_email_send_rate_limit", status: 429, message: "x" } });
    const result = await sendEmailLoginCode("a@b.jp", "/");
    expect(result).toEqual({ ok: false, message: expect.stringContaining("少し時間をおいて") });
  });
});

describe("verifyEmailLoginCode", () => {
  beforeEach(() => verifyOtp.mockReset());

  it("verifies a normalized code as an email OTP", async () => {
    verifyOtp.mockResolvedValue({ data: {}, error: null });

    await expect(verifyEmailLoginCode(" A@B.jp ", "１２３ ４５６")).resolves.toEqual({ ok: true });

    expect(verifyOtp).toHaveBeenCalledWith({ email: "a@b.jp", token: "123456", type: "email" });
  });

  it("rejects a too-short code without calling Supabase", async () => {
    const result = await verifyEmailLoginCode("a@b.jp", "123");
    expect(result.ok).toBe(false);
    expect(verifyOtp).not.toHaveBeenCalled();
  });

  it("maps an expired or wrong code to a Japanese message", async () => {
    verifyOtp.mockResolvedValue({ data: {}, error: { code: "otp_expired", status: 403, message: "Token has expired or is invalid" } });
    const result = await verifyEmailLoginCode("a@b.jp", "123456");
    expect(result).toEqual({ ok: false, message: expect.stringContaining("有効期限") });
  });
});

describe("helpers", () => {
  it("normalizes pasted codes", () => {
    expect(normalizeOtp("12-34 56")).toBe("123456");
    expect(normalizeOtp("９８７６５４３２")).toBe("98765432");
  });

  it("accepts 6 to 10 digits", () => {
    expect(isValidOtp("12345")).toBe(false);
    expect(isValidOtp("123456")).toBe(true);
    expect(isValidOtp("1234567890")).toBe(true);
    expect(isValidOtp("12345678901")).toBe(false);
  });

  it("never echoes Supabase's raw message", () => {
    expect(emailOtpErrorMessage({ code: "unexpected_failure", message: "secret detail" }, "send")).not.toContain("secret");
    expect(emailOtpErrorMessage(null, "verify")).toContain("ログインできませんでした");
  });
});
