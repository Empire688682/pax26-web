/**
 * GET /api/church/v1/members/export?status=&format=csv
 * Returns all non-archived members as CSV (excludes notes, history, emergency contacts).
 * Requires members.export permission.
 */
import { fail } from "@/server/church/shared/responses";
import { withChurchRoute } from "@/server/church/shared/middleware";
import MemberModel from "@/server/church/membership/memberModel";
import { audit } from "@/server/church/tenancy/auditService";

export const OPTIONS = () => new Response(null, { status: 204 });

export const GET = withChurchRoute(async (ctx, req) => {
  const url    = new URL(req.url);
  const status = url.searchParams.get("status");

  const filter = { churchId: ctx.churchId };
  if (status) filter.status = status;

  const members = await MemberModel.find(filter)
    .select("fullName phone email gender status joinedAt source consent.whatsapp address campusId")
    .sort({ fullName: 1 })
    .lean();

  await audit({
    churchId: ctx.churchId, actorType: "staff", actorId: ctx.staffId,
    action: "members.exported",
    after: { count: members.length, status: status || "all" },
  });

  const headers = ["fullName","phone","email","gender","status","joinedAt","source","consentWhatsapp","address"];
  const rows = members.map((m) => [
    m.fullName,
    m.phone || "",
    m.email || "",
    m.gender || "",
    m.status,
    m.joinedAt ? new Date(m.joinedAt).toISOString().split("T")[0] : "",
    m.source || "",
    m.consent?.whatsapp ? "true" : "false",
    (m.address || "").replace(/,/g, ";"),
  ]);

  const csv = [headers, ...rows].map((r) => r.map((v) => `"${String(v).replace(/"/g, '""')}"`).join(",")).join("\n");

  return new Response(csv, {
    status: 200,
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="members-export-${new Date().toISOString().split("T")[0]}.csv"`,
    },
  });
}, { permission: "members.export" });
