import type { Metadata } from "next";
import { acessoContabilidade } from "@/lib/contabilidade/auth";
import { lerDados } from "@/lib/contabilidade/store";
import Entrar from "./Entrar";
import Painel from "./Painel";

// barr4k.com/contabilidade — controle financeiro privado do Barr4k (entradas, saídas, gráficos por categoria).
// Só abre com login da Twitch nas contas do painel admin (src/lib/admins.ts).
export const dynamic = "force-dynamic";
export const metadata: Metadata = {
  title: "Contabilidade · barr4k",
  robots: { index: false, follow: false },
};

export default async function ContabilidadePage() {
  const acesso = await acessoContabilidade();
  if (acesso !== "ok") return <Entrar negado={acesso === "negado"} />;
  return <Painel inicial={await lerDados()} />;
}
