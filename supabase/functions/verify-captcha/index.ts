const corsHeaders = {
  "Access-Control-Allow-Origin": Deno.env.get("APP_ORIGIN") ?? "null",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

Deno.serve(async (request) => {
  if (request.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (request.method !== "POST") return Response.json({ success: false }, { status: 405, headers: corsHeaders });

  const secret = Deno.env.get("TURNSTILE_SECRET_KEY");
  const appOrigin = Deno.env.get("APP_ORIGIN");
  if (!secret || !appOrigin) return Response.json({ success: false, error: "CAPTCHA verification is not configured." }, { status: 503, headers: corsHeaders });
  if (request.headers.get("origin") !== appOrigin) return Response.json({ success: false }, { status: 403, headers: corsHeaders });

  try {
    const { token } = await request.json();
    if (typeof token !== "string" || token.length < 10 || token.length > 4096) {
      return Response.json({ success: false }, { status: 400, headers: corsHeaders });
    }
    const body = new URLSearchParams({ secret, response: token });
    const forwardedFor = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim();
    if (forwardedFor) body.set("remoteip", forwardedFor);
    const response = await fetch("https://challenges.cloudflare.com/turnstile/v0/siteverify", { method: "POST", body });
    if (!response.ok) return Response.json({ success: false }, { status: 502, headers: corsHeaders });
    const result = await response.json();
    const expectedHostname = new URL(appOrigin).hostname;
    return Response.json({ success: result.success === true && result.hostname === expectedHostname }, { status: 200, headers: corsHeaders });
  } catch {
    return Response.json({ success: false }, { status: 400, headers: corsHeaders });
  }
});
