import { NextResponse } from "next/server";
import { acessoContabilidade } from "@/lib/contabilidade/auth";
import { abrirComprovante, salvarComprovante } from "@/lib/contabilidade/store";

export const dynamic = "force-dynamic";

const negado = () => NextResponse.json({ error: "Sem acesso." }, { status: 401 });
const MAX = 4 * 1024 * 1024; // a Vercel recusa corpo acima de ~4,5 MB (a tela já reduz as fotos)

// Envia o comprovante (form-data "arquivo"); devolve o caminho pra gravar no lançamento.
export async function POST(req: Request) {
  if ((await acessoContabilidade()) !== "ok") return negado();
  const form = await req.formData().catch(() => null);
  const arquivo = form?.get("arquivo");
  if (!(arquivo instanceof Blob) || arquivo.size === 0) return NextResponse.json({ error: "Nenhum arquivo." }, { status: 400 });
  if (arquivo.size > MAX) return NextResponse.json({ error: "Arquivo grande demais (máx. 4 MB)." }, { status: 400 });
  try {
    return NextResponse.json({ caminho: await salvarComprovante(arquivo, arquivo.type) });
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 400 });
  }
}

// Abre o comprovante: na Vercel redireciona pra um link temporário do bucket privado.
export async function GET(req: Request) {
  if ((await acessoContabilidade()) !== "ok") return negado();
  const c = new URL(req.url).searchParams.get("c") ?? "";
  const r = await abrirComprovante(c);
  if (!r) return NextResponse.json({ error: "Comprovante não encontrado." }, { status: 404 });
  if ("url" in r) return NextResponse.redirect(r.url, { headers: { "Cache-Control": "no-store" } });
  return new NextResponse(new Uint8Array(r.bytes), { headers: { "Content-Type": r.tipo, "Cache-Control": "private, no-store" } });
}
