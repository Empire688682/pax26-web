/**
 * GET  /api/church/v1/finance  — list records (?type=&from=&to=)
 * POST /api/church/v1/finance  — create record
 */
import mongoose from "mongoose";
import { z } from "zod";
import { ok, fail, created } from "@/server/church/shared/responses";
import { withChurchRoute } from "@/server/church/shared/middleware";
import { FinanceRecordModel } from "@/server/church/finance/financeModel";
import { audit } from "@/server/church/tenancy/auditService";

export const OPTIONS = () => new Response(null, { status: 204 });

export const GET = withChurchRoute(async (ctx, req) => {
  const url = new URL(req.url);
  const filter = { churchId: ctx.churchId };
  if (url.searchParams.get("type")) filter.type = url.searchParams.get("type");
  if (url.searchParams.get("from")) filter.date = { $gte: new Date(url.searchParams.get("from")) };
  if (url.searchParams.get("to"))   filter.date = { ...(filter.date || {}), $lte: new Date(url.searchParams.get("to")) };

  const [records, totals] = await Promise.all([
    FinanceRecordModel.find(filter).sort({ date: -1 }).limit(200).lean(),
    FinanceRecordModel.aggregate([
      { $match: { churchId: new mongoose.Types.ObjectId(ctx.churchId) } },
      { $group: { _id: "$type", total: { $sum: "$amount" } } },
    ]),
  ]);
  await audit({ churchId: ctx.churchId, actorType: "staff", actorId: ctx.staffId, action: "finance.records.viewed" });
  return ok({ records, totals: Object.fromEntries(totals.map((t) => [t._id, t.total])) });
}, { permission: "members.view", entitlement: "finance" });

const Schema = z.object({
  type:        z.enum(["income","expense","donation"]),
  category:    z.string().max(100).optional(),
  description: z.string().max(500).optional(),
  amount:      z.number().positive(),
  currency:    z.string().max(5).optional(),
  date:        z.string(),
  reference:   z.string().max(100).optional(),
  memberId:    z.string().optional(),
});

export const POST = withChurchRoute(async (ctx, req) => {
  const parsed = Schema.safeParse(await req.json());
  if (!parsed.success) return fail("VALIDATION_ERROR", "Check the record fields.", parsed.error.flatten().fieldErrors);
  const record = await FinanceRecordModel.create({ churchId: ctx.churchId, recordedBy: ctx.staffId, ...parsed.data });
  await audit({ churchId: ctx.churchId, actorType: "staff", actorId: ctx.staffId, action: "finance.record.created", entity: "ChurchFinanceRecord", entityId: String(record._id), after: { type: record.type, amount: record.amount } });
  return created({ record });
}, { permission: "members.view", entitlement: "finance" });
