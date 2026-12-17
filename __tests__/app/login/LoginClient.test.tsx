import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import LoginClient from "@/app/(public)/login/LoginClient";

jest.mock("@/lib/auth/oauth.client", () => ({ signInWithGoogle: jest.fn() }));
jest.mock("@/lib/auth/emailOtp.client", () => ({
  sendEmailLoginCode: jest.fn(),
  verifyEmailLoginCode: jest.fn(),
}));
jest.mock("@/lib/utils/hardNavigate", () => ({ hardNavigate: jest.fn() }));
jest.mock("next/navigation", () => ({
  useSearchParams: () => new URLSearchParams("next=%2Finvites%2Fabc"),
}));

import { signInWithGoogle as mockedSignInWithGoogle } from "@/lib/auth/oauth.client";
import {
  sendEmailLoginCode as mockedSend,
  verifyEmailLoginCode as mockedVerify,
} from "@/lib/auth/emailOtp.client";
import { hardNavigate as mockedHardNavigate } from "@/lib/utils/hardNavigate";

const signInWithGoogle = mockedSignInWithGoogle as jest.Mock;
const sendEmailLoginCode = mockedSend as jest.Mock;
const verifyEmailLoginCode = mockedVerify as jest.Mock;

const assign = mockedHardNavigate as jest.Mock;

function goToCodeStep(address = "me@example.com") {
  fireEvent.change(screen.getByLabelText("メールアドレス"), { target: { value: address } });
  fireEvent.click(screen.getByRole("button", { name: "コードを送る" }));
}

describe("LoginClient", () => {
  beforeEach(() => {
    signInWithGoogle.mockReset();
    signInWithGoogle.mockResolvedValue({ data: {}, error: null });
    sendEmailLoginCode.mockReset();
    sendEmailLoginCode.mockResolvedValue({ ok: true });
    verifyEmailLoginCode.mockReset();
    verifyEmailLoginCode.mockResolvedValue({ ok: true });
    assign.mockReset();
  });

  it("renders the Google login entry point", () => {
    render(<LoginClient />);
    expect(
      screen.getByRole("heading", { name: "ログイン・新規登録" })
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Googleでログイン" })
    ).toBeInTheDocument();
  });

  it("starts Google login with next when clicked", async () => {
    render(<LoginClient />);
    fireEvent.click(screen.getByRole("button", { name: "Googleでログイン" }));

    await waitFor(() =>
      expect(signInWithGoogle).toHaveBeenCalledWith("/invites/abc")
    );
  });

  it("renders the email login form next to Google", () => {
    render(<LoginClient />);
    expect(screen.getByRole("heading", { name: "メールでログイン" })).toBeInTheDocument();
    expect(screen.getByLabelText("メールアドレス")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "コードを送る" })).toBeDisabled();
  });

  it("sends a code, then logs in and moves to next", async () => {
    render(<LoginClient />);
    goToCodeStep();

    await waitFor(() =>
      expect(sendEmailLoginCode).toHaveBeenCalledWith("me@example.com", "/invites/abc")
    );
    expect(await screen.findByText(/me@example.com にコードを送りました/)).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText("ログインコード"), { target: { value: "123456" } });
    fireEvent.click(screen.getByRole("button", { name: "ログイン" }));

    await waitFor(() => expect(verifyEmailLoginCode).toHaveBeenCalledWith("me@example.com", "123456"));
    await waitFor(() => expect(assign).toHaveBeenCalledWith("/invites/abc"));
  });

  it("shows the send error and stays on the address step", async () => {
    sendEmailLoginCode.mockResolvedValue({ ok: false, message: "少し時間をおいて" });
    render(<LoginClient />);
    goToCodeStep();

    expect(await screen.findByText("少し時間をおいて")).toBeInTheDocument();
    expect(screen.queryByLabelText("ログインコード")).not.toBeInTheDocument();
  });

  it("shows the verify error and does not move", async () => {
    verifyEmailLoginCode.mockResolvedValue({ ok: false, message: "有効期限が切れています" });
    render(<LoginClient />);
    goToCodeStep();
    fireEvent.change(await screen.findByLabelText("ログインコード"), { target: { value: "000000" } });
    fireEvent.click(screen.getByRole("button", { name: "ログイン" }));

    expect(await screen.findByText("有効期限が切れています")).toBeInTheDocument();
    expect(assign).not.toHaveBeenCalled();
    expect(screen.getByRole("button", { name: "ログイン" })).not.toBeDisabled();
  });

  it("can resend the code and go back to change the address", async () => {
    render(<LoginClient />);
    goToCodeStep();
    fireEvent.click(await screen.findByRole("button", { name: "コードを送り直す" }));
    await waitFor(() => expect(sendEmailLoginCode).toHaveBeenCalledTimes(2));

    fireEvent.click(screen.getByRole("button", { name: "アドレスを変える" }));
    expect(screen.getByLabelText("メールアドレス")).toHaveValue("me@example.com");
  });
});
