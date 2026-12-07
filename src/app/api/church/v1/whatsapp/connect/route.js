/**
 * POST /api/church/v1/whatsapp/connect
 *
 * Church WhatsApp connection — mirrors the seller use-token + exchange-code flow
 * but stores credentials on Church.whatsapp (AES-256-GCM encrypted token).
 *
 * Two entry points from the frontend:
 *   { mode: "embedded", code, wabaId?, phoneNumberId? }  — FB Embedded Signup code
 *   { mode: "token",    accessToken }                    — raw short-lived token
 *
 * Returns: { phones: [...] } — caller picks a phone via /whatsapp/select
 */
import crypto from "crypto";
import { connectDb } from "@/app/ults/db/ConnectDb";
import { fail, ok } from "@/server/church/shared/responses";
import { withChurchRoute } from "@/server/church/shared/middleware";
import ChurchModel from "@/server/church/tenancy/churchModel";
import ChurchTempSessionModel from "@/server/church/communication/churchTempSessionModel";

/** fetch with hard timeout to prevent Meta API calls from hanging indefinitely */
function fetchWithTimeout(url, opts = {}, ms = 10000) {
  const ctrl = new AbortController();
  const id    = setTimeout(() => ctrl.abort(), ms);
  return fetch(url, { ...opts, signal: ctrl.signal }).finally(() => clearTimeout(id));
}

/** Exchange authorization code for access token */
async function exchangeCode(code) {
  const params = new URLSearchParams({
    client_id:     process.env.META_APP_ID,
    client_secret: process.env.META_APP_SECRET,
    code,
  });
  const res  = await fetchWithTimeout(`https://graph.facebook.com/v22.0/oauth/access_token?${params}`, {}, 10000);
  const data = await res.json();
  if (data.error) throw new Error(data.error.message);
  return data.access_token;
}

/** Upgrade short-lived token to long-lived (~60d) */
async function longLivedToken(shortToken) {
  const res  = await fetchWithTimeout(`https://graph.facebook.com/v22.0/oauth/access_token?grant_type=fb_exchange_token&client_id=${process.env.META_APP_ID}&client_secret=${process.env.META_APP_SECRET}&fb_exchange_token=${shortToken}`, {}, 10000);
  const data = await res.json();
  if (data.error || !data.access_token) throw new Error(data.error?.message || "Token upgrade failed");
  return data.access_token;
}

/** Validate token with Meta debug_token endpoint */
async function validateToken(token) {
  try {
    const res  = await fetchWithTimeout(`https://graph.facebook.com/v22.0/debug_token?input_token=${token}&access_token=${process.env.META_APP_ID}|${process.env.META_APP_SECRET}`, {}, 10000);
    const data = await res.json();
    return !!data?.data?.is_valid;
  } catch { return false; }
}

/** Subscribe app to WABA webhooks */
async function subscribeWaba(wabaId, token) {
  try {
    await fetchWithTimeout(`https://graph.facebook.com/v22.0/${wabaId}/subscribed_apps`, {
      method: "POST",
      headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    }, 8000);
  } catch(err) { console.warn("[church-wa] subscribe WABA:", err.message); }
}

/** Discover phone numbers from a Meta access token */
async function discoverPhones(token, hintWabaId, hintPhoneId) {
  const phones = [];

  if (hintWabaId && hintPhoneId) {
    const [phoneRes, wabaRes] = await Promise.all([
      fetchWithTimeout(`https://graph.facebook.com/v22.0/${hintPhoneId}?fields=id,display_phone_number,verified_name,quality_rating&access_token=${token}`, {}, 8000),
      fetchWithTimeout(`https://graph.facebook.com/v22.0/${hintWabaId}?fields=id,name&access_token=${token}`, {}, 8000),
    ]);
    const [pd, wd] = await Promise.all([phoneRes.json(), wabaRes.json()]);
    if (!pd.error) phones.push({ id: pd.id, display: pd.display_phone_number, name: pd.verified_name, quality: pd.quality_rating || "UNKNOWN", wabaId: hintWabaId, wabaName: wd.name || "" });
  } else {
    const bizRes  = await fetchWithTimeout(`https://graph.facebook.com/v22.0/me/businesses?access_token=${token}`, {}, 8000);
    const bizData = await bizRes.json();
    if (bizData.error) throw new Error(`Business lookup failed: ${bizData.error.message}`);
    for (const biz of bizData?.data || []) {
      const wabaRes  = await fetchWithTimeout(`https://graph.facebook.com/v22.0/${biz.id}/owned_whatsapp_business_accounts?access_token=${token}`, {}, 8000);
      const wabaData = await wabaRes.json();
      for (const waba of wabaData?.data || []) {
        const phoneRes  = await fetchWithTimeout(`https://graph.facebook.com/v22.0/${waba.id}/phone_numbers?fields=id,display_phone_number,verified_name,quality_rating&access_token=${token}`, {}, 8000);
        const phoneData = await phoneRes.json();
        for (const p of phoneData?.data || []) {
          phones.push({ id: p.id, display: p.display_phone_number, name: p.verified_name, quality: p.quality_rating || "UNKNOWN", wabaId: waba.id, wabaName: waba.name || "" });
        }
      }
    }
  }
  return phones;
}

export const POST = withChurchRoute(async (ctx, req) => {
  const body = await req.json();
  const { mode, code, accessToken: rawToken, wabaId: hintWabaId, phoneNumberId: hintPhoneId } = body;

  if (!["embedded", "token"].includes(mode)) return fail("VALIDATION_ERROR", "mode must be 'embedded' or 'token'.");

  try {
    // 1. Get access token
    let token;
    if (mode === "embedded") {
      if (!code) return fail("VALIDATION_ERROR", "code is required for embedded mode.");
      token = await exchangeCode(code);
    } else {
      if (!rawToken) return fail("VALIDATION_ERROR", "accessToken is required for token mode.");
      const valid = await validateToken(rawToken);
      if (!valid) return fail("AUTH_REQUIRED", "Invalid Meta access token.");
      token = await longLivedToken(rawToken);
    }

    // 2. Discover phones
    const phones = await discoverPhones(token, hintWabaId, hintPhoneId);
    if (!phones.length) return fail("NOT_FOUND", "No WhatsApp phone numbers found on this Meta account.");

    // 3. Block: check no other church has already claimed any of these numbers
    for (const phone of phones) {
      const conflict = await ChurchModel.findOne({
        "whatsapp.phoneNumberId": phone.id,
        "whatsapp.connected":     true,
        _id: { $ne: ctx.churchId },
      }).select("name slug").lean();
      if (conflict) {
        return fail("CONFLICT", `The number ${phone.display} is already connected to another church workspace (${conflict.name}). Disconnect it there first.`);
      }
    }

    // 4. Subscribe to WABA webhooks (once per unique WABA)
    const seen = new Set();
    for (const p of phones) {
      if (!seen.has(p.wabaId)) { await subscribeWaba(p.wabaId, token); seen.add(p.wabaId); }
    }

    // 5. Store in TempSession (10-minute TTL)
    const sessionId = crypto.randomUUID();
    await ChurchTempSessionModel.create({
      sessionId,
      churchId:    ctx.churchId,
      accessToken: token,
      phones,
      expiresAt:   new Date(Date.now() + 10 * 60 * 1000),
    });

    // If only one phone, auto-select it
    if (phones.length === 1) {
      await _selectPhone(ctx.churchId, phones[0], token);
      // Re-fetch to confirm save
      const updated = await ChurchModel.findById(ctx.churchId).select("whatsapp").lean();
      return ok({
        autoConnected: true,
        phone: phones[0],
        whatsapp: {
          connected:     updated.whatsapp?.connected    || true,
          displayPhone:  updated.whatsapp?.displayPhone || phones[0].display,
          phoneNumberId: updated.whatsapp?.phoneNumberId|| phones[0].id,
          wabaId:        updated.whatsapp?.wabaId       || phones[0].wabaId,
          connectedAt:   updated.whatsapp?.connectedAt  || new Date(),
        },
      });
    }

    return ok({ sessionId, phones });
  } catch (err) {
    console.error("[church whatsapp/connect] error:", err.message, err.stack);
    if (err?.code) return fail(err.code, err.message);
    return fail("UPSTREAM_FAILED", `WhatsApp connection failed: ${err.message}`, null, 502);
  }
}, { permission: "church.settings.manage" });

/** Shared select helper used by both auto-connect and /whatsapp/select */
export async function _selectPhone(churchId, phone, token) {
  const { encryptSecret } = await import("@/server/church/shared/crypto");
  const { audit }         = await import("@/server/church/tenancy/auditService");

  await ChurchModel.findByIdAndUpdate(churchId, {
    $set: {
      "whatsapp.connected":       true,
      "whatsapp.accessTokenEnc":  encryptSecret(token),
      "whatsapp.wabaId":          phone.wabaId,
      "whatsapp.phoneNumberId":   phone.id,
      "whatsapp.displayPhone":    phone.display,
      "whatsapp.connectedAt":     new Date(),
    },
  });

  await audit({
    churchId,
    actorType: "staff",
    actorId:   "system",
    action:    "church.whatsapp.connected",
    after:     { phoneNumberId: phone.id, display: phone.display },
  });

  return { applied: true };
}
