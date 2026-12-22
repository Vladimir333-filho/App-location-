import "jsr:@supabase/functions-js/edge-runtime.d.ts";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SERVICE_ROLE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const KAMBA_KEY = Deno.env.get("KAMBASMS_API_KEY")!;

const allowedOrigins = new Set([
  "https://quotamobv1.vercel.app",
  "http://localhost:5173",
]);

function corsHeaders(origin: string | null) {
  const allowed = origin && allowedOrigins.has(origin) ? origin : "https://quotamobv1.vercel.app";
  return {
    "Access-Control-Allow-Origin": allowed,
    "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Vary": "Origin",
  };
}

function json(data: unknown, status: number, origin: string | null) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { ...corsHeaders(origin), "Content-Type": "application/json", "Cache-Control": "no-store" },
  });
}

function normalizePhone(value: unknown): { local: string; international: string } | null {
  if (typeof value !== "string") return null;
  const digits = value.replace(/\D/g, "");
  const local = digits.startsWith("244") ? digits.slice(3) : digits;
  if (!/^9\d{8}$/.test(local)) return null;
  return { local, international: `+244${local}` };
}

Deno.serve(async (req: Request) => {
  const origin = req.headers.get("Origin");
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders(origin) });
  if (req.method !== "POST") return json({ error: "Método não permitido." }, 405, origin);

  if (!KAMBA_KEY || !SUPABASE_URL || !SERVICE_ROLE_KEY) {
    return json({ error: "Serviço temporariamente indisponível." }, 503, origin);
  }

  try {
    const body = await req.json();
    const action = body?.action;
    const phone = normalizePhone(body?.phone);
    if (!phone) return json({ error: "Introduza um número angolano válido." }, 400, origin);

    const lookup = await fetch(
      `${SUPABASE_URL}/rest/v1/motoristas?telefone=eq.${phone.local}&ativo=eq.true&select=id&limit=1`,
      { headers: { apikey: SERVICE_ROLE_KEY, Authorization: `Bearer ${SERVICE_ROLE_KEY}` } },
    );
    if (!lookup.ok) return json({ error: "Não foi possível processar o pedido." }, 503, origin);
    const drivers = await lookup.json();
    const driverId = Array.isArray(drivers) && drivers.length ? drivers[0].id : null;

    // A chave kamba_test_ usa o simulador determinístico stateless;
    // a chave live continua a usar o serviço OTP de produção.
    const sandbox = KAMBA_KEY.startsWith("kamba_test_");
    const base = "https://api.kambasms.ao/otp";

    if (action === "send") {
      // Não revelar se o número existe. Só enviar para números activos registados.
      if (!driverId) return json({ success: true, message: "Se o número estiver registado, receberá um código de verificação." }, 200, origin);

      const sent = await fetch(`${base}/send`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-API-Key": KAMBA_KEY,
          "Idempotency-Key": `qm-reset-${crypto.randomUUID()}`,
        },
        body: JSON.stringify({ phone: phone.international }),
      });
      const result = await sent.json().catch(() => ({}));
      if (!sent.ok || (!sandbox && !result.otp_id)) {
        console.error("KAMBASMS_OTP_SEND_FAILED", JSON.stringify({
          status: sent.status,
          error: typeof result.error === "string" ? result.error : null,
          code: typeof result.code === "string" ? result.code : null,
          message: typeof result.message === "string" ? result.message : null,
        }));
        return json({ error: "A KambaSMS recusou o pedido de OTP. Verifica a chave e as permissões da API no painel." }, 502, origin);
      }
      return json({
        success: true,
        message: "Se o número estiver registado, receberá um código de verificação.",
        // O simulador determinístico não cria sessão otp_id nem devolve código variável.
        otp_id: sandbox ? "sandbox-deterministic" : result.otp_id,
        expires_in: sandbox ? null : (result.expires_in ?? 300),
        ...(sandbox ? { test_code: "123456" } : {}),
      }, 200, origin);
    }

    if (action === "verify") {
      const otpId = typeof body?.otp_id === "string" ? body.otp_id : "";
      const otpCode = typeof body?.code === "string" ? body.code : "";
      const newPassword = typeof body?.new_password === "string" ? body.new_password : "";
      if (!driverId || (!sandbox && !otpId) || !/^\d{6}$/.test(otpCode) || newPassword.length < 8 || newPassword.length > 72) {
        return json({ error: "Código inválido ou expirado, ou dados incompletos." }, 400, origin);
      }

      const verified = await fetch(`${base}/verify`, {
        method: "POST",
        headers: { "Content-Type": "application/json", "X-API-Key": KAMBA_KEY },
        body: JSON.stringify(sandbox
          ? { phone: phone.international, code: otpCode }
          : { phone: phone.international, code: otpCode, otp_id: otpId }),
      });
      const verification = await verified.json().catch(() => ({}));
      if (!verified.ok || verification.success !== true) {
        return json({ error: "Código inválido ou expirado." }, 400, origin);
      }

      // Sandbox valida apenas a integração. Nunca altera palavras-passe reais.
      if (sandbox) {
        return json({
          success: true,
          test_mode: true,
          password_updated: false,
          message: "Código de teste confirmado. A palavra-passe real não foi alterada.",
        }, 200, origin);
      }

      const updated = await fetch(`${SUPABASE_URL}/auth/v1/admin/users/${driverId}`, {
        method: "PUT",
        headers: {
          "Content-Type": "application/json",
          apikey: SERVICE_ROLE_KEY,
          Authorization: `Bearer ${SERVICE_ROLE_KEY}`,
        },
        body: JSON.stringify({ password: newPassword }),
      });
      if (!updated.ok) {
        return json({ error: "Não foi possível actualizar a palavra-passe. Contacte o administrador." }, 502, origin);
      }
      return json({ success: true, message: "Palavra-passe actualizada com sucesso." }, 200, origin);
    }

    return json({ error: "Acção inválida." }, 400, origin);
  } catch {
    return json({ error: "Pedido inválido ou serviço temporariamente indisponível." }, 400, origin);
  }
});