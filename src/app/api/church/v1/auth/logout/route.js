/**
 * POST /api/church/v1/auth/logout — clear the ChurchToken cookie.
 */
export async function POST() {
  const res = Response.json({ success: true, data: null }, { status: 200 });
  res.headers.append(
    "Set-Cookie",
    "ChurchToken=; HttpOnly; Path=/; Max-Age=0; SameSite=Lax; Secure",
  );
  return res;
}

export async function OPTIONS() {
  return new Response(null, { status: 204, headers: { "Access-Control-Allow-Origin": "*" } });
}
