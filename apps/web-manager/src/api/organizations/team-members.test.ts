import { randomUUID, createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { Pool } from "pg";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { createPostgresAuthRepository, TeamFunctionsRepository } from "@hhousing/data-access";
import { parseInviteOperatorInput } from "@hhousing/api-contracts";
import {
  acceptTeamMemberInvitation, inviteOperator, resendTeamMemberInvitation, validateTeamMemberInvitation
} from "./team-members";

vi.mock("../../lib/operator-context", () => ({
  isAccountOwner: async ({ userId }: { userId: string }) => userId === "owner"
}));
vi.mock("@hhousing/data-access", async importOriginal => ({
  ...await importOriginal<typeof import("@hhousing/data-access")>(),
  createAuditLogRepositoryFromEnv: () => ({ createAuditLog: vi.fn() })
}));

const details = {
  email: "member@example.test", fullName: "Test Member", phone: "+243 000 000 111",
  functionCodes: ["LEASING_AGENT", "ACCOUNTANT"]
};

it("rejects partial, unknown, duplicate or malformed invitation details", () => {
  for (const changes of [{ fullName: " " }, { phone: "not a number" }, { functionCodes: [] },
    { functionCodes: ["ROOT"] }, { functionCodes: ["ADMIN", "ADMIN"] }]) {
    expect(parseInviteOperatorInput({ ...details, ...changes }, "a").success).toBe(false);
  }
});

// Opt in only with an empty, disposable PostgreSQL database on a private local socket.
const socket = process.env.TEAM_INVITE_TEST_SOCKET;
describe.runIf(socket && /^\/(private\/)?tmp\/team-invite\.[a-zA-Z0-9]+$/.test(socket))("team invitation PostgreSQL flow", () => {
  const pool = new Pool({ host: socket, port: 55817, database: "team_invitation_test_" + process.env.TEAM_INVITE_TEST_RUN, max: 4 });
  const repository = createPostgresAuthRepository(pool);
  const teamFunctionsRepository = new TeamFunctionsRepository(pool);
  const session = (organizationId: string, userId = "owner") => ({
    role: "operator" as const, userId, organizationId, memberships: [], capabilities: { canOwnProperties: false }
  });
  const identity = vi.fn();
  const sendInvitationEmail = vi.fn();
  const deps = {
    repository, teamFunctionsRepository, createId: () => randomUUID(), sendInvitationEmail,
    inviteLinkBaseUrl: "https://haraka.example.test/team-invite",
    supabaseAdminUrl: "https://auth.example.test", supabaseServiceRoleKey: "mock",
    createMembershipId: () => randomUUID(), requestBrandId: "haraka"
  };
  const issue = async (email: string, org = "a", codes = details.functionCodes, user = "owner") => {
    const result = await inviteOperator({
      session: session(org, user), body: { ...details, email, functionCodes: codes, organizationId: "evil" }
    }, { ...deps, inviteLinkBaseUrl: org === "b" ? "https://orbit.example.test/team-invite" : deps.inviteLinkBaseUrl });
    if (!result.body.success) throw new Error(result.body.error);
    const link = new URL(result.body.data.activationLink);
    expect(sendInvitationEmail).toHaveBeenLastCalledWith(expect.objectContaining({ organizationId: org, activationLink: link.href }));
    return { id: result.body.data.invitationId, token: link.searchParams.get("token")! };
  };
  const accept = (token: string, user: string, brand = "haraka") => acceptTeamMemberInvitation({
    session: session("elsewhere", user), body: { token, functionCodes: ["ADMIN"], phone: "111", organizationId: "evil" }
  }, { ...deps, requestBrandId: brand });

  beforeAll(async () => {
    vi.stubGlobal("fetch", identity);
    identity.mockImplementation(async (url: string, init: RequestInit) => {
      if (init.method === "POST") return Response.json({ id: "new" });
      if (url.includes("?page=")) return Response.json({ users: [] });
      const id = url.split("/").pop();
      return Response.json({ id, email: id + "@example.test" });
    });
    const migration = (file: string) => readFileSync("../../db/migrations/" + file + ".sql", "utf8");
    await pool.query(`
      create table platform_user_statuses (user_id text, status text);
      create table organizations (id text primary key, name text, brand_id text, principal_user_id text, status text);
      insert into organizations values ('a','Haraka','haraka','owner','active'), ('b','Orbit','orbit','owner','active');
      ${migration("0005_init_organization_memberships")}
      ${migration("0009_team_functions_and_permissions")}
      ${migration("0021_team_member_invitations")}
      alter table organization_memberships drop constraint organization_memberships_role_check;
      alter table team_member_invitations drop constraint team_member_invitations_role_check;
      alter table team_member_invitations add check (role = 'operator');
      insert into organization_memberships(id, organization_id, user_id, role)
        values ('ma','a','owner','operator'),('mb','b','owner','operator'),('limited','a','limited','operator');
      insert into team_functions(id,organization_id,function_code,display_name,permissions)
        select id || code,id,code,code,perms::jsonb from organizations cross join
          (values ('LEASING_AGENT','["read"]'),('ACCOUNTANT','["finance"]'),('ADMIN','["*"]'),
                  ('MAINTENANCE_MANAGER','["manage_team","read"]')) t(code,perms);
      insert into member_functions(id,organization_id,member_id,function_id)
        values ('limited-grant','a','limited','aMAINTENANCE_MANAGER');
    `);
    await pool.query(`insert into team_member_invitations
      (id,organization_id,email,role,token_hash,expires_at,created_by_user_id)
      values ('old','a','legacy@example.test','operator',$1,now()+interval '1 day','owner')`,
      [createHash("sha256").update("legacy-token").digest("hex")]);
    await pool.query(migration("0097_team_invitation_details"));
  });
  afterAll(async () => { vi.unstubAllGlobals(); await pool.end(); });

  it("preserves a pending legacy invite without adding permissions", async () => {
    expect((await accept("legacy-token", "legacy")).status).toBe(200);
    const row = await repository.getMembershipByUserAndOrg("legacy", "a");
    expect(row?.teamPhone).toBeNull();
    expect(await teamFunctionsRepository.listMemberFunctions(row!.id)).toEqual([]);
  });

  it("resends stored details, checks identity and brand, and consumes only once under contention", async () => {
    const first = await issue(details.email);
    const resend = await resendTeamMemberInvitation({ session: session("a"), invitationId: first.id }, deps);
    if (!resend.body.success) throw new Error(resend.body.error);
    const token = new URL(resend.body.data.activationLink).searchParams.get("token")!;
    expect((await accept(first.token, "member")).status).toBe(404);
    expect((await validateTeamMemberInvitation({ token }, { ...deps, requestBrandId: "orbit" })).status).toBe(404);
    expect((await accept(token, "member", "orbit")).status).toBe(404);
    expect((await accept(token, "wrong")).status).toBe(403);
    const results = await Promise.all([accept(token, "member"), accept(token, "member")]);
    expect(results.filter(r => r.status === 200)).toHaveLength(1);
    expect((await accept(token, "member")).status).toBe(404);
    const member = await repository.getMembershipByUserAndOrg("member", "a");
    expect(member).toMatchObject({ teamFullName: details.fullName, teamPhone: "+243000000111", role: "operator", status: "active" });
    const grants = await teamFunctionsRepository.listMemberFunctions(member!.id);
    expect(grants.map(g => g.id).sort()).toEqual(["aACCOUNTANT", "aLEASING_AGENT"]);
    expect(grants.flatMap(g => g.permissions).sort()).toEqual(["finance", "read"]);
    expect(await repository.getMembershipByUserAndOrg("member", "b")).toBeNull();
    const duplicate = await issue(details.email, "a", ["ADMIN"]);
    expect((await accept(duplicate.token, "member")).status).toBe(409);
    expect(await teamFunctionsRepository.listMemberFunctions(member!.id)).toHaveLength(2);
  });

  it("creates a new Orbit identity without changing an existing user", async () => {
    const { token } = await issue("new@example.test", "b");
    const result = await acceptTeamMemberInvitation({ session: null, body: {
      token, fullName: "Other Name", password: "OnlyForTests!2030"
    } }, { ...deps, requestBrandId: "orbit" });
    expect(result.status).toBe(200);
    const member = await repository.getMembershipByUserAndOrg("new", "b");
    expect(member?.teamFullName).toBe(details.fullName);
    expect((await teamFunctionsRepository.listMemberFunctions(member!.id)).map(g => g.id).sort())
      .toEqual(["bACCOUNTANT", "bLEASING_AGENT"]);
    expect(identity.mock.calls.some(([, init]) => init.method === "PUT")).toBe(false);
  });

  it("prevents resending a privileged invite with a less privileged account", async () => {
    const { id } = await issue("privileged@example.test", "a", ["ADMIN"]);
    const result = await resendTeamMemberInvitation({ session: session("a", "limited"), invitationId: id }, deps);
    expect(result.status).toBe(403);
    const stored = await repository.listTeamMemberInvitationsByOrganization("a");
    expect(stored.find(invite => invite.id === id)?.revokedAtIso).toBeNull();
  });

  it("enforces the sender's permission ceiling and rechecks withdrawn authority", async () => {
    for (const code of ["ADMIN", "ACCOUNTANT"]) {
      const result = await inviteOperator({ session: session("a", "limited"), body: { ...details, functionCodes: [code] } }, deps);
      expect(result.status).toBe(403);
    }
    const { token } = await issue("revoked@example.test", "a", ["LEASING_AGENT"], "limited");
    await pool.query("delete from member_functions where id = 'limited-grant'");
    const posts = () => identity.mock.calls.filter(([, init]) => init.method === "POST").length;
    const before = posts();
    const denied = await acceptTeamMemberInvitation({
      session: null, body: { token, fullName: details.fullName, password: "TestOnly!123" }
    }, deps);
    expect(denied.status).toBe(409);
    expect(posts()).toBe(before);
    expect((await accept(token, "revoked")).status).toBe(409);
    expect(await repository.getMembershipByUserAndOrg("revoked", "a")).toBeNull();
  });

  it("rejects expired, suspended and cross-organization actions", async () => {
    const { id, token } = await issue("blocked@example.test");
    const foreign = await resendTeamMemberInvitation({ session: session("b"), invitationId: id }, deps);
    expect(foreign.status).toBe(404);
    await pool.query("insert into platform_user_statuses values ('blocked','suspended')");
    expect((await accept(token, "blocked")).status).toBe(409);
    await pool.query("update team_member_invitations set expires_at = now() where id = $1", [id]);
    expect((await accept(token, "blocked")).status).toBe(404);
    expect(await repository.getMembershipByUserAndOrg("blocked", "a")).toBeNull();
  });

  it("rolls back token, membership and every grant on an assignment failure", async () => {
    const { token } = await issue("rollback@example.test");
    await pool.query(`alter table member_functions add constraint reject_test_grant
      check (function_id <> 'aACCOUNTANT') not valid`);
    await expect(accept(token, "rollback")).rejects.toThrow("reject_test_grant");
    expect(await repository.getMembershipByUserAndOrg("rollback", "a")).toBeNull();
    await pool.query("alter table member_functions drop constraint reject_test_grant");
    expect((await accept(token, "rollback")).status).toBe(200);
  });
});
