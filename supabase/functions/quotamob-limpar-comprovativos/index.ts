import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "npm:@supabase/supabase-js@2.49.1";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Content-Type": "application/json",
};

// Apenas as três contas órfãs identificadas na auditoria de 17/11/2026.
const CONTAS_TESTE_CONFIRMADAS = [
  "48975a76-ccd7-4033-9050-af1bbc8ffe8e",
  "c2b655f3-e244-40c9-b335-194b33dc6a77",
  "4a7d5b74-bcb4-4e00-b737-92d50fc85bc3",
];

function response(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: corsHeaders });
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return response({ error: "Método não permitido." }, 405);

  const authorization = req.headers.get("Authorization") || "";
  const token = authorization.replace(/^Bearer\s+/i, "").trim();
  if (!token || token.toLowerCase() === "null" || token.toLowerCase() === "undefined") {
    return response({ error: "Sessão não encontrada. Entra novamente." }, 401);
  }

  const supabaseUrl = Deno.env.get("SUPABASE_URL");
  const anonKey = Deno.env.get("SUPABASE_ANON_KEY");
  const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!supabaseUrl || !anonKey || !serviceRoleKey) {
    return response({ error: "Configuração interna incompleta." }, 500);
  }

  const authClient = createClient(supabaseUrl, anonKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { data: authData, error: authError } = await authClient.auth.getUser(token);
  if (authError || !authData.user) {
    console.warn("quotamob-limpar-comprovativos: token rejeitado", authError?.message || "utilizador não encontrado");
    return response({ error: "Sessão inválida ou expirada. Sai da conta e entra novamente." }, 401);
  }

  const adminClient = createClient(supabaseUrl, serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { data: profile, error: profileError } = await adminClient
    .from("motoristas")
    .select("id, role, ativo")
    .eq("id", authData.user.id)
    .maybeSingle();

  if (profileError) return response({ error: "Não foi possível validar o perfil administrativo." }, 500);
  if (!profile || profile.role !== "admin" || profile.ativo !== true) {
    return response({ error: "Apenas um administrador activo pode executar esta limpeza." }, 403);
  }

  try {
    // Pré-validação: nunca apagar uma conta que entretanto tenha recebido um perfil.
    const { data: perfisDasContas, error: perfisError } = await adminClient
      .from("motoristas")
      .select("id")
      .in("id", CONTAS_TESTE_CONFIRMADAS);
    if (perfisError) throw perfisError;
    if ((perfisDasContas || []).length > 0) {
      return response({ error: "Uma das contas de teste recebeu um perfil. Limpeza interrompida por segurança." }, 409);
    }

    // Remove apenas os perfis já arquivados/anónimos e os respectivos registos privados.
    const { data: arquivoData, error: arquivoError } = await adminClient.rpc("quotamob_limpar_registos_teste");
    if (arquivoError) throw arquivoError;

    // Elimina apenas as três contas órfãs confirmadas na auditoria.
    let contasRemovidas = 0;
    for (const userId of CONTAS_TESTE_CONFIRMADAS) {
      const { data: userData, error: getUserError } = await adminClient.auth.admin.getUserById(userId);
      if (getUserError && !String(getUserError.message || "").toLowerCase().includes("not found")) {
        throw getUserError;
      }
      if (userData?.user) {
        const { error: deleteError } = await adminClient.auth.admin.deleteUser(userId);
        if (deleteError) throw deleteError;
        contasRemovidas += 1;
      }
    }

    // Segurança: esta rotina nunca elimina ficheiros do bucket comprovativos.
    // Os comprovativos são documentos financeiros e devem permanecer preservados.
    return response({
      success: true,
      contas_teste_removidas: contasRemovidas,
      ...arquivoData,
      comprovativos_removidos: 0,
      comprovativos_preservados: true,
      mensagem: "Limpeza concluída. As contas de teste confirmadas foram processadas; todos os comprovativos foram preservados.",
    });
  } catch (error) {
    console.error("quotamob-limpar-comprovativos:", error);
    return response({ error: "A limpeza foi interrompida. Contacta o suporte antes de repetir para verificar os elementos já processados." }, 500);
  }
});
