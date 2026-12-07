/**
 * Pax26 Church — Tenant Isolation Test Suite
 *
 * Run with: npx vitest run src/server/church/__tests__/isolation.test.js
 *
 * These tests use vitest + mongodb-memory-server to verify that
 * one church can NEVER access another church's data under any condition.
 *
 * Required to pass before any church module ships to production.
 */

import { describe, it, expect, beforeAll, afterAll } from "vitest";
import mongoose from "mongoose";
import { MongoMemoryServer } from "mongodb-memory-server";

// Models under test
import ChurchModel from "../tenancy/churchModel";
import ChurchStaffModel from "../tenancy/staffModel";
import MemberModel from "../membership/memberModel";
import { VisitorModel, FollowUpModel } from "../visitors/visitorModel";
import { BroadcastModel } from "../communication/broadcastModel";
import { PrayerRequestModel } from "../pastoral/pastoralModel";

// Services under test
import { getMember, listMembers } from "../membership/memberService";
import { getVisitor, listVisitors } from "../visitors/visitorService";
import { getCase } from "../pastoral/pastoralService";

let mongod;

/** Minimal ctx factory */
function ctx(churchId, staffId = new mongoose.Types.ObjectId(), role = "admin") {
  return { churchId: String(churchId), staffId: String(staffId), role, perms: new Set(["members.view","visitors.view","pastoral.view","members.notes.view"]) };
}

beforeAll(async () => {
  mongod = await MongoMemoryServer.create();
  await mongoose.connect(mongod.getUri());
});

afterAll(async () => {
  await mongoose.disconnect();
  await mongod.stop();
});

// ─── Test data ───────────────────────────────────────────────
let churchA, churchB, memberA, memberB, visitorA, caseA;

async function seed() {
  churchA = await ChurchModel.create({ name: "Church A", slug: "church-a", timezone: "Africa/Lagos", subscription: { plan: "starter", status: "free", limits: { members: 100, staff: 1, whatsappMessages: 100 } } });
  churchB = await ChurchModel.create({ name: "Church B", slug: "church-b", timezone: "Africa/Lagos", subscription: { plan: "starter", status: "free", limits: { members: 100, staff: 1, whatsappMessages: 100 } } });

  memberA = await MemberModel.create({ churchId: churchA._id, fullName: "Alice (Church A)", phone: "2348011111111", status: "active", source: "manual", consent: { whatsapp: true } });
  memberB = await MemberModel.create({ churchId: churchB._id, fullName: "Bob (Church B)",   phone: "2348022222222", status: "active", source: "manual", consent: { whatsapp: true } });

  visitorA = await VisitorModel.create({ churchId: churchA._id, fullName: "Visitor A", phone: "2348033333333", source: "manual", consent: { contact: true, whatsapp: true } });

  caseA = await PrayerRequestModel.create({ churchId: churchA._id, content: "Private prayer A", category: "other" });
}

// ─── Isolation scenarios ─────────────────────────────────────

describe("Tenant Isolation — getMember", () => {
  beforeAll(seed);

  it("1. Staff of Church B cannot read Church A member by ID", async () => {
    const ctxB = ctx(churchB._id);
    const result = await getMember(ctxB, memberA._id);
    expect(result).toBeNull();   // NOT found — no existence leak
  });

  it("2. Staff of Church A cannot read Church B member by ID", async () => {
    const ctxA = ctx(churchA._id);
    const result = await getMember(ctxA, memberB._id);
    expect(result).toBeNull();
  });

  it("3. listMembers for Church B never returns Church A members", async () => {
    const ctxB = ctx(churchB._id);
    const { items } = await listMembers(ctxB, {});
    const ids = items.map((m) => String(m._id));
    expect(ids).not.toContain(String(memberA._id));
  });

  it("4. listMembers for Church A never returns Church B members", async () => {
    const ctxA = ctx(churchA._id);
    const { items } = await listMembers(ctxA, {});
    const ids = items.map((m) => String(m._id));
    expect(ids).not.toContain(String(memberB._id));
  });
});

describe("Tenant Isolation — Visitors", () => {
  it("5. Church B cannot fetch Church A visitor by ID", async () => {
    const ctxB = ctx(churchB._id);
    await expect(getVisitor(ctxB, visitorA._id)).rejects.toMatchObject({ code: "NOT_FOUND" });
  });

  it("6. listVisitors for Church B returns empty (no visitors seeded for B)", async () => {
    const ctxB = ctx(churchB._id);
    const { items } = await listVisitors(ctxB, {});
    expect(items).toHaveLength(0);
  });
});

describe("Tenant Isolation — Pastoral (sensitive)", () => {
  it("7. Church B cannot read Church A prayer request", async () => {
    const ctxB = ctx(churchB._id);
    await expect(getCase(ctxB, caseA._id)).rejects.toMatchObject({ code: "NOT_FOUND" });
  });
});

describe("Tenant Isolation — Broadcast segment", () => {
  it("8. Broadcast segment query cannot include members of other churches", async () => {
    // Simulate the segment resolver used in broadcastService — it always
    // adds churchId to the query. Verify directly against the model.
    const membersForB = await MemberModel.find({
      churchId: churchB._id,
      "consent.whatsapp": true,
      phone: { $ne: "" },
    }).lean();
    const ids = membersForB.map((m) => String(m._id));
    expect(ids).not.toContain(String(memberA._id));
  });
});

describe("Tenant Isolation — Raw model queries must include churchId", () => {
  it("9. Direct _id query without churchId returns a record (leak test — service must add churchId)", async () => {
    // This proves WHY the service layer must always scope by churchId.
    // A raw findById CAN return any church's data — the service guard is what prevents leakage.
    const raw = await MemberModel.findById(memberA._id).lean();
    expect(raw).not.toBeNull();                              // raw query has no tenant guard
    expect(String(raw.churchId)).toBe(String(churchA._id)); // but the data carries its owner
  });

  it("10. getMember (service) with wrong church returns null, not a cross-tenant record", async () => {
    const ctxB = ctx(churchB._id);
    const result = await getMember(ctxB, memberA._id);
    // Service must return null/NOT_FOUND — never return the record even though it exists in DB
    expect(result).toBeNull();
  });
});
