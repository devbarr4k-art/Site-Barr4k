import { getSessionUsername } from "@/lib/auth";
import { isAdmin } from "@/lib/admins";

// barr4k.com/contabilidade é privado: só entra quem fez login com a Twitch numa das contas
// do painel admin (ADMIN_USERNAMES em src/lib/admins.ts — hoje barr4k e luizpragi).
export type Acesso = "fora" | "negado" | "ok";

export async function acessoContabilidade(): Promise<Acesso> {
  const user = await getSessionUsername();
  if (!user) return "fora";
  return isAdmin(user) ? "ok" : "negado";
}
