/**
 * POST /api/church/v1/members/import
 * Accepts a CSV text body (Content-Type: text/csv) or JSON { csv: "..." }.
 *
 * Expected CSV columns (case-insensitive):
 *   fullName (required), phone, email, gender, status, consentWhatsapp, address
 *
 * Returns: { imported, skipped, duplicates[], errors[] }
 * Plan member limit is enforced — import stops when limit is reached.
 */
import mongoose from "mongoose";
import { fail, ok } from "@/server/church/shared/responses";
import { withChurchRoute } from "@/server/church/shared/middleware";
import MemberModel from "@/server/church/membership/memberModel";
import ChurchModel from "@/server/church/tenancy/churchModel";
import { effectiveLimits } from "@/server/church/tenancy/service";
import { audit } from "@/server/church/tenancy/auditService";
import { normalizePhone } from "@/server/church/shared/i18n";

function parseCSV(text) {
  const lines = text.replace(/\r\n/g, "\n").replace(/\r/g, "\n").trim().split("\n");
  if (lines.length < 2) return [];
  const headers = lines[0].split(",").map((h) => h.trim().toLowerCase().replace(/\s+/g, ""));
  return lines.slice(1).filter((l) => l.trim()).map((line) => {
    const vals = line.split(",").map((v) => v.trim().replace(/^"(.*)"$/, "$1"));
    return Object.fromEntries(headers.map((h, i) => [h, vals[i] ?? ""]));
  });
}


export const OPTIONS = () => new Response(null, { status: 204 });

export const POST = withChurchRoute(async (ctx, req) => {
  // Accept CSV as text/csv body or JSON { csv: "..." }
  const contentType = req.headers.get("content-type") || "";
  let csvText = "";
  if (contentType.includes("text/csv")) {
    csvText = await req.text();
  } else {
    const json = await req.json();
    csvText = json.csv || "";
  }

  if (!csvText.trim()) return fail("VALIDATION_ERROR", "No CSV data provided.");

  const rows = parseCSV(csvText);
  if (!rows.length) return fail("VALIDATION_ERROR", "CSV is empty or malformed.");

  const church = await ChurchModel.findById(ctx.churchId).lean();
  const limits = effectiveLimits(church);
  const currentCount = await MemberModel.countDocuments({ churchId: ctx.churchId, status: { $ne: "archived" } });
  const slots = limits.members === 0 ? Infinity : limits.members - currentCount;

  let imported = 0, skipped = 0;
  const duplicates = [], errors = [];

  for (let i = 0; i < rows.length; i++) {
    if (imported >= slots) {
      skipped += (rows.length - i);
      errors.push({ row: i + 2, reason: `Member limit reached (${limits.members}). Remaining rows skipped.` });
      break;
    }

    const r = rows[i];
    const fullName = r.fullname || r.full_name || r.name || "";
    if (!fullName) { errors.push({ row: i + 2, reason: "Missing fullName" }); continue; }

    const phone = normalizePhone(r.phone || r.phonenumber || r.phone_number || "");
    // Duplicate check by phone
    if (phone) {
      const dup = await MemberModel.findOne({ churchId: ctx.churchId, phone }).select("_id fullName").lean();
      if (dup) {
        duplicates.push({ row: i + 2, fullName, phone, existingName: dup.fullName });
        skipped++;
        continue;
      }
    } else {
      // Fuzzy name duplicate
      const nameDup = await MemberModel.findOne({
        churchId: ctx.churchId,
        fullName: { $regex: `^${fullName.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}$`, $options: "i" },
      }).select("_id fullName").lean();
      if (nameDup) {
        duplicates.push({ row: i + 2, fullName, phone: "", existingName: nameDup.fullName });
        skipped++;
        continue;
      }
    }

    try {
      await MemberModel.create({
        churchId: ctx.churchId,
        fullName: fullName.trim(),
        phone,
        email: (r.email || "").toLowerCase().trim(),
        gender: ["male","female"].includes((r.gender||"").toLowerCase()) ? r.gender.toLowerCase() : "",
        status: ["visitor","new","active","inactive","transferred"].includes(r.status) ? r.status : "new",
        source: "import",
        consent: { whatsapp: r.consentwhatsapp !== "false" && r.consentwhatsapp !== "0" },
        address: r.address || "",
      });
      imported++;
    } catch (err) {
      errors.push({ row: i + 2, fullName, reason: err.message });
    }
  }

  await audit({
    churchId: ctx.churchId, actorType: "staff", actorId: ctx.staffId,
    action: "members.imported",
    after: { imported, skipped, duplicates: duplicates.length, errors: errors.length },
  });

  return ok({ imported, skipped, duplicates, errors });
}, { permission: "members.create" });
