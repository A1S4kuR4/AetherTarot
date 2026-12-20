import { renderToStaticMarkup } from "react-dom/server";
import { redirect } from "next/navigation";
import { beforeEach, describe, expect, it, vi } from "vitest";
import AdminPage from "@/app/admin/page";
import { GET } from "@/app/api/admin/summary/route";
import { createAdminClient } from "@/lib/supabase/admin";
import { requireBetaTesterAccess } from "@/server/beta/access";
import { ReadingServiceError } from "@/server/reading/errors";

vi.mock("@/lib/supabase/admin", () => ({ createAdminClient: vi.fn() }));
vi.mock("@/server/beta/access", () => ({ requireBetaTesterAccess: vi.fn() }));
vi.mock("next/navigation", () => ({ redirect: vi.fn() }));

describe("admin access without the local development role override", () => {
  beforeEach(() => {
    vi.resetAllMocks();
  });

  it("redirects guests to login with the admin return path", async () => {
    const redirectSignal = new Error("redirect");
    vi.mocked(redirect).mockImplementation(() => { throw redirectSignal; });
    vi.mocked(requireBetaTesterAccess).mockRejectedValue(
      new ReadingServiceError("unauthorized", "请先登录。", 401),
    );

    await expect(AdminPage({ searchParams: Promise.resolve({}) })).rejects.toBe(redirectSignal);
    expect(redirect).toHaveBeenCalledWith("/login?next=/admin");
    expect(requireBetaTesterAccess).toHaveBeenCalledWith("admin");
    expect(createAdminClient).not.toHaveBeenCalled();
  });

  it("shows the access denial to a non-admin without loading the dashboard", async () => {
    vi.mocked(requireBetaTesterAccess).mockRejectedValue(
      new ReadingServiceError("forbidden", "无管理后台权限。", 403),
    );

    const html = renderToStaticMarkup(await AdminPage({ searchParams: Promise.resolve({}) }));
    expect(html).toContain("无法访问管理后台");
    expect(html).not.toContain("运营来源漏斗");
    expect(redirect).not.toHaveBeenCalled();
    expect(requireBetaTesterAccess).toHaveBeenCalledWith("admin");
    expect(createAdminClient).not.toHaveBeenCalled();
  });

  it.each([
    ["unauthorized", 401],
    ["forbidden", 403],
  ] as const)("returns only an error for %s summary requests", async (code, status) => {
    const message = "无法访问管理后台";
    vi.mocked(requireBetaTesterAccess).mockRejectedValue(new ReadingServiceError(code, message, status));
    const response = await GET();
    expect(response.status).toBe(status);
    expect(await response.json()).toEqual({ error: { code, message } });
    expect(requireBetaTesterAccess).toHaveBeenCalledWith("admin");
    expect(createAdminClient).not.toHaveBeenCalled();
  });
});
