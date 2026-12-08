import { describe, expect, it } from "vitest";
import {
  canManageMember,
  inviteDaysLeft,
  isInviteTokenFormat,
  manageableRoles,
  removalBlocker,
  roleChangeBlocker,
  type TeamActor,
} from "./team-rules";

const owner: TeamActor = { memberId: "m-owner", role: "owner" };
const admin: TeamActor = { memberId: "m-admin", role: "admin" };
const member: TeamActor = { memberId: "m-member", role: "member" };

describe("manageableRoles", () => {
  it("руководителя назначает только руководитель", () => {
    expect(manageableRoles("owner")).toEqual(["owner", "admin", "member"]);
    expect(manageableRoles("admin")).toEqual(["admin", "member"]);
    expect(manageableRoles("member")).toEqual([]);
  });
});

describe("canManageMember", () => {
  it("себя не трогаем", () => {
    expect(canManageMember(owner, { id: "m-owner", role: "owner" })).toBe(false);
    expect(canManageMember(admin, { id: "m-admin", role: "admin" })).toBe(false);
  });
  it("старший специалист не управляет руководителем", () => {
    expect(canManageMember(admin, { id: "x", role: "owner" })).toBe(false);
    expect(canManageMember(admin, { id: "x", role: "member" })).toBe(true);
    expect(canManageMember(owner, { id: "x", role: "owner" })).toBe(true);
  });
  it("рядовой специалист никем не управляет", () => {
    expect(canManageMember(member, { id: "x", role: "member" })).toBe(false);
  });
});

describe("roleChangeBlocker", () => {
  it("свою роль менять нельзя — даже единственному руководителю", () => {
    expect(roleChangeBlocker(owner, { id: "m-owner", role: "owner" }, "member", 1)).toBe("self");
    expect(roleChangeBlocker(owner, { id: "m-owner", role: "owner" }, "member", 3)).toBe("self");
  });
  it("в центре остаётся хотя бы один руководитель", () => {
    expect(roleChangeBlocker(owner, { id: "o2", role: "owner" }, "admin", 1)).toBe("lastOwner");
    expect(roleChangeBlocker(owner, { id: "o2", role: "owner" }, "admin", 2)).toBeNull();
  });
  it("старший специалист не назначает и не снимает руководителя", () => {
    expect(roleChangeBlocker(admin, { id: "x", role: "member" }, "owner", 1)).toBe("ownerOnly");
    expect(roleChangeBlocker(admin, { id: "x", role: "owner" }, "member", 2)).toBe("ownerOnly");
    expect(roleChangeBlocker(admin, { id: "x", role: "member" }, "admin", 1)).toBeNull();
  });
  it("рядовой специалист роли не меняет", () => {
    expect(roleChangeBlocker(member, { id: "x", role: "member" }, "admin", 1)).toBe("ownerOnly");
  });
});

describe("removalBlocker", () => {
  it("нельзя убрать себя и последнего руководителя", () => {
    expect(removalBlocker(owner, { id: "m-owner", role: "owner" }, 2, 0)).toBe("self");
    expect(removalBlocker(owner, { id: "o2", role: "owner" }, 1, 0)).toBe("lastOwner");
    expect(removalBlocker(owner, { id: "o2", role: "owner" }, 2, 0)).toBeNull();
  });
  it("сначала передать детей", () => {
    expect(removalBlocker(owner, { id: "x", role: "member" }, 1, 2)).toBe("hasChildren");
    expect(removalBlocker(admin, { id: "x", role: "member" }, 1, 0)).toBeNull();
  });
  it("старший специалист не убирает руководителя", () => {
    expect(removalBlocker(admin, { id: "x", role: "owner" }, 2, 0)).toBe("ownerOnly");
  });
});

describe("invite token and expiry", () => {
  it("принимает только 43 символа base64url", () => {
    expect(isInviteTokenFormat("A".repeat(43))).toBe(true);
    expect(isInviteTokenFormat("a-_".repeat(14) + "b")).toBe(true);
    expect(isInviteTokenFormat("A".repeat(42))).toBe(false);
    expect(isInviteTokenFormat(`${"A".repeat(42)}=`)).toBe(false);
    expect(isInviteTokenFormat("../../etc/passwd")).toBe(false);
  });
  it("дни до конца срока: неполные сутки считаются днём, истёкшее — 0", () => {
    const now = new Date("2026-12-08T10:00:00Z");
    expect(inviteDaysLeft(new Date("2026-12-15T09:59:00Z"), now)).toBe(7);
    expect(inviteDaysLeft(new Date("2026-12-08T22:00:00Z"), now)).toBe(1);
    expect(inviteDaysLeft(new Date("2026-12-08T09:00:00Z"), now)).toBe(0);
  });
});
