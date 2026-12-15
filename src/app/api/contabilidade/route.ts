import { NextResponse } from "next/server";
import { acessoContabilidade } from "@/lib/contabilidade/auth";
import { apagarComprovantes, comprovanteEmUso, ehMes, gravarDados, idValido, lerDados, limparCategorias, limparImposto, limparLancamento, limparRelatorio, novoId } from "@/lib/contabilidade/store";
import { somaMeses, type Lancamento } from "@/lib/contabilidade/types";

export const dynamic = "force-dynamic";

const negado = () => NextResponse.json({ error: "Sem acesso." }, { status: 401 });

export async function GET() {
  if ((await acessoContabilidade()) !== "ok") return negado();
  try {
    return NextResponse.json(await lerDados(), { headers: { "Cache-Control": "no-store" } });
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 500 });
  }
}

// Uma rota só pra todas as mudanças: { acao: "salvar" | "excluir" | "categorias" | "imposto" | "excluirImposto", ... }
// Sempre lê a versão mais nova, aplica a mudança e grava; devolve tudo atualizado.
export async function POST(req: Request) {
  if ((await acessoContabilidade()) !== "ok") return negado();
  const body = (await req.json().catch(() => ({}))) as Record<string, unknown>;
  try {
    const d = await lerDados();

    if (body.acao === "salvar") {
      const l = limparLancamento(body.lancamento, d.categorias);
      if (!l) return NextResponse.json({ error: "Confira o valor e a data." }, { status: 400 });
      const idx = d.lancamentos.findIndex((x) => x.id === l.id);
      if (idx >= 0) {
        const antes = d.lancamentos[idx];
        d.lancamentos[idx] = { ...l, criadoEm: antes.criadoEm };
        // trocou ou tirou o comprovante: apaga o arquivo antigo (se nenhum outro lançamento usa)
        if (antes.comprovante && antes.comprovante !== l.comprovante && !comprovanteEmUso(d, antes.comprovante)) {
          await apagarComprovantes([antes.comprovante]);
        }
      } else {
        // "repetir" = lança igual nos próximos meses (aluguel, salário do editor...)
        const vezes = Math.max(1, Math.min(24, Number(body.repetir) || 1));
        const novos: Lancamento[] = Array.from({ length: vezes }, (_, i) => ({
          ...l,
          id: i === 0 ? l.id : novoId(),
          data: somaMeses(l.data, i),
          comprovante: i === 0 ? l.comprovante : "", // o comprovante é só do primeiro
          obs: vezes > 1 ? `${l.obs ? l.obs + " · " : ""}${i + 1}/${vezes}`.slice(0, 300) : l.obs,
        }));
        d.lancamentos.push(...novos);
      }
    } else if (body.acao === "excluir") {
      if (!idValido(body.id)) return NextResponse.json({ error: "Lançamento inválido." }, { status: 400 });
      const sai = d.lancamentos.find((x) => x.id === body.id);
      d.lancamentos = d.lancamentos.filter((x) => x.id !== body.id);
      if (sai?.comprovante && !comprovanteEmUso(d, sai.comprovante)) await apagarComprovantes([sai.comprovante]);
    } else if (body.acao === "categorias") {
      const cats = limparCategorias(body.categorias);
      // lançamentos de categoria apagada vão pra primeira categoria do mesmo tipo
      d.lancamentos = d.lancamentos.map((l) =>
        cats.some((c) => c.id === l.categoria && c.tipo === l.tipo) ? l : { ...l, categoria: cats.find((c) => c.tipo === l.tipo)!.id },
      );
      d.categorias = cats;
    } else if (body.acao === "imposto") {
      // um imposto por mês: salvar de novo o mesmo mês substitui
      const i = limparImposto(body.imposto);
      if (!i) return NextResponse.json({ error: "Confira o mês e o valor do imposto." }, { status: 400 });
      const antes = d.impostos.find((x) => x.mes === i.mes);
      d.impostos = [...d.impostos.filter((x) => x.mes !== i.mes), { ...i, criadoEm: antes?.criadoEm ?? i.criadoEm }];
      if (antes?.comprovante && antes.comprovante !== i.comprovante && !comprovanteEmUso(d, antes.comprovante)) await apagarComprovantes([antes.comprovante]);
    } else if (body.acao === "excluirImposto") {
      if (!ehMes(body.mes)) return NextResponse.json({ error: "Mês inválido." }, { status: 400 });
      const sai = d.impostos.find((x) => x.mes === body.mes);
      d.impostos = d.impostos.filter((x) => x.mes !== body.mes);
      if (sai?.comprovante && !comprovanteEmUso(d, sai.comprovante)) await apagarComprovantes([sai.comprovante]);
    } else if (body.acao === "relatorio") {
      // um relatório por mês: salvar de novo substitui; arquivos que saíram são apagados
      const r = limparRelatorio(body.relatorio);
      if (!r) return NextResponse.json({ error: "Anexe um arquivo ou escreva alguma coisa." }, { status: 400 });
      const antes = d.relatorios.find((x) => x.mes === r.mes);
      d.relatorios = [...d.relatorios.filter((x) => x.mes !== r.mes), { ...r, criadoEm: antes?.criadoEm ?? r.criadoEm }].sort((a, b) => a.mes.localeCompare(b.mes));
      const saiu = (antes?.arquivos ?? []).map((a) => a.caminho).filter((c) => !comprovanteEmUso(d, c));
      if (saiu.length) await apagarComprovantes(saiu);
    } else if (body.acao === "excluirRelatorio") {
      if (!ehMes(body.mes)) return NextResponse.json({ error: "Mês inválido." }, { status: 400 });
      const sai = d.relatorios.find((x) => x.mes === body.mes);
      d.relatorios = d.relatorios.filter((x) => x.mes !== body.mes);
      const apagar = (sai?.arquivos ?? []).map((a) => a.caminho).filter((c) => !comprovanteEmUso(d, c));
      if (apagar.length) await apagarComprovantes(apagar);
    } else {
      return NextResponse.json({ error: "Ação desconhecida." }, { status: 400 });
    }

    return NextResponse.json(await gravarDados(d));
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 500 });
  }
}
