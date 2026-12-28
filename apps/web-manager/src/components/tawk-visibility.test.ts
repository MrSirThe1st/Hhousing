import { describe, expect, it, vi } from "vitest";
import { excludesEmbeddedChat, pauseEmbeddedChat, type ChatApi } from "./tawk-visibility";

describe("embedded support visibility", () => {
  it.each([
    "/invite", "/tenant/activate", "/tenant/activate/", "/team-invite", "/owner-portal/invite",
    "/activate", "/activate-reseller-admin", "/signup", "/forgot-password", "/reset-password",
    "/tenant/reset-password", "/admin/settings", "/reseller", "/maintenance"
  ])("does not load Tawk on %s", path => {
    expect(excludesEmbeddedChat(path)).toBe(true);
  });

  it.each(["/", "/login", "/dashboard", "/dashboard/billing", "/contact", "/invite-help"])(
    "keeps support available on %s", path => {
      expect(excludesEmbeddedChat(path)).toBe(false);
    }
  );

  it("disconnects an existing widget and resumes support after navigation", () => {
    const api = { hideWidget: vi.fn(), shutdown: vi.fn(), start: vi.fn() };
    const resume = pauseEmbeddedChat(api);
    expect(api.hideWidget).toHaveBeenCalledOnce();
    expect(api.shutdown).toHaveBeenCalledOnce();
    expect(api.start).not.toHaveBeenCalled();
    resume();
    expect(api.start).toHaveBeenCalledWith({ showWidget: true });
  });

  it("also hides a widget that loads late and restores its previous callback", () => {
    const original = vi.fn();
    const api: ChatApi = { onLoad: original };
    const resume = pauseEmbeddedChat(api);
    api.hideWidget = vi.fn();
    api.showWidget = vi.fn();
    api.onLoad?.();
    expect(original).toHaveBeenCalledOnce();
    expect(api.hideWidget).toHaveBeenCalledOnce();
    resume();
    expect(api.showWidget).toHaveBeenCalledOnce();
    expect(api.onLoad).toBe(original);
  });
});
