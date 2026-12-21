import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { GET, POST } from "./route";

describe("/api/internal/move-outs/apply-due", () => {
  beforeEach(() => {
    process.env.CRON_SECRET = "test-cron-secret";
  });

  afterEach(() => {
    delete process.env.CRON_SECRET;
  });

  it("rejects requests without the cron secret", async () => {
    const response = await GET(new Request("http://localhost/api/internal/move-outs/apply-due"));
    expect(response.status).toBe(401);
  });

  it("rejects POST without the cron secret", async () => {
    const response = await POST(
      new Request("http://localhost/api/internal/move-outs/apply-due", { method: "POST" })
    );
    expect(response.status).toBe(401);
  });
});
