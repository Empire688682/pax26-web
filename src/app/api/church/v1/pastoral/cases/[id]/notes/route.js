/**
 * POST /api/church/v1/pastoral/cases/:id/notes — add a confidential note
 */
import { z } from "zod";
import { ok, fail } from "@/server/church/shared/responses";
import { withChurchRoute } from "@/server/church/shared/middleware";
import { addCaseNote, getCase } from "@/server/church/pastoral/pastoralService";

export const OPTIONS = () => new Response(null, { status: 204 });

export const GET = withChurchRoute(async (ctx, req, { params }) => {
  try {
    return ok({ case: await getCase(ctx, params.id) });
  } catch (err) {
    if (err?.code) return fail(err.code, err.message);
    return fail("SERVER_ERROR", "Could not load case.", null, 500);
  }
}, { permission: "pastoral.view", entitlement: "pastoral" });

export const POST = withChurchRoute(async (ctx, req, { params }) => {
  const { body } = await req.json();
  if (!body || body.length < 2) return fail("VALIDATION_ERROR", "Note body is required.");
  try {
    return ok({ case: await addCaseNote(ctx, params.id, body) });
  } catch (err) {
    if (err?.code) return fail(err.code, err.message);
    return fail("SERVER_ERROR", "Could not add note.", null, 500);
  }
}, { permission: "pastoral.manage", entitlement: "pastoral" });
