"use client";

import { useEffect, useMemo, useState } from "react";
import { ChevronDown, ChevronRight, Eye, EyeOff } from "lucide-react";
import Pagination, { usePagination } from "@/components/ui/Pagination";
import { brl, type Categoria, type Imposto, type Lancamento, type Tipo } from "@/lib/contabilidade/types";

type Linha = { id: string; nome: string; cor: string; valor: number; n: number; fora?: boolean };

/**
 * "Quanto deu cada categoria": total de cada uma desde o começo ou num ano,
 * sem depender do período escolhido no painel. Clicar abre o detalhe da categoria.
 */
export default function TotaisCategorias({ categorias, lancamentos, impostos, onAbrir, onImposto, onAlternar }: {
  categorias: Categoria[];
  lancamentos: Lancamento[]; // já com o filtro de conta do painel
  impostos: Imposto[];
  onAbrir: (id: string) => void;
  onImposto: () => void;
  onAlternar: (id: string) => void; // olhinho: tira/volta da soma
}) {
  const [tipo, setTipo] = useState<Tipo>("entrada");
  const [ano, setAno] = useState<string>("sempre");
  // fechada por padrão: abre na setinha (e lembra se ele deixou aberta)
  const [aberto, setAberto] = useState(false);
  useEffect(() => { setAberto(localStorage.getItem("ct-totais-aberto") === "1"); }, []);
  const alternar = () => setAberto((a) => { localStorage.setItem("ct-totais-aberto", a ? "0" : "1"); return !a; });

  const anos = useMemo(() => {
    const s = new Set<string>();
    for (const l of lancamentos) s.add(l.data.slice(0, 4));
    for (const i of impostos) s.add(i.mes.slice(0, 4));
    return [...s].sort((a, b) => b.localeCompare(a));
  }, [lancamentos, impostos]);
  const anoValido = ano === "sempre" || anos.includes(ano) ? ano : "sempre";
  const noAno = (data: string) => anoValido === "sempre" || data.startsWith(anoValido);

  const linhas = useMemo(() => {
    const m = new Map<string, Linha>();
    // todas as categorias aparecem (na ordem dele), mesmo as zeradas, que vão pro fim
    for (const c of categorias.filter((c) => c.tipo === tipo)) m.set(c.id, { id: c.id, nome: c.nome, cor: c.cor, valor: 0, n: 0, fora: c.fora });
    for (const l of lancamentos) {
      if (l.tipo !== tipo || !noAno(l.data)) continue;
      const x = m.get(l.categoria) ?? { id: l.categoria, nome: "Sem categoria", cor: "#64748b", valor: 0, n: 0 };
      x.valor += l.valor; x.n++;
      m.set(l.categoria, x);
    }
    if (tipo === "saida") {
      const imps = impostos.filter((i) => noAno(i.mes));
      const v = imps.reduce((a, i) => a + i.valor, 0);
      if (v > 0) m.set("__imposto", { id: "__imposto", nome: "Imposto", cor: "#e879f9", valor: v, n: imps.length });
    }
    // desligadas no olhinho vão pro fim, riscadas
    return [...m.values()].sort((a, b) => Number(!!a.fora) - Number(!!b.fora) || b.valor - a.valor);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [categorias, lancamentos, impostos, tipo, anoValido]);

  const somam = linhas.filter((l) => !l.fora);
  const total = somam.reduce((a, l) => a + l.valor, 0);
  const max = Math.max(1, ...somam.map((l) => l.valor));
  const pag = usePagination(linhas, 8);
  const cor = tipo === "entrada" ? "var(--in)" : "var(--out)";

  return (
    <section className="ct-card p-5">
      <button onClick={alternar} aria-expanded={aberto} className="-m-2 flex w-[calc(100%+1rem)] items-center justify-between gap-3 rounded-xl p-2 text-left transition-colors hover:bg-white/[.03]">
        <h2 className="ct-title text-base">Quanto deu cada categoria</h2>
        <span className="flex items-center gap-2 text-xs font-semibold text-[var(--muted)]">
          <span className="hidden sm:inline">{aberto ? "Fechar" : "Ver"}</span>
          <ChevronDown className={`h-5 w-5 transition-transform ${aberto ? "rotate-180" : ""}`} />
        </span>
      </button>
      {aberto && <>
      <div className="mb-4 mt-5 flex">
        <div className="flex w-full rounded-lg bg-[var(--bg)] p-0.5 text-xs sm:w-auto">
          {([["entrada", "Entradas"], ["saida", "Saídas"]] as const).map(([k, n]) => (
            <button key={k} onClick={() => { setTipo(k); pag.setPage(1); }} className={`flex-1 whitespace-nowrap rounded-md px-3 py-1.5 font-semibold ${tipo === k ? "bg-[var(--card-2)] text-[var(--text)]" : "text-[var(--muted)]"}`}>{n}</button>
          ))}
        </div>
      </div>

      {/* Desde o começo ou um ano */}
      <div className="-mx-5 mb-4 flex gap-1.5 overflow-x-auto px-5 text-xs" data-lenis-prevent>
        {["sempre", ...anos].map((a) => (
          <button key={a} onClick={() => { setAno(a); pag.setPage(1); }}
            className={`shrink-0 rounded-full border px-3 py-1.5 font-semibold transition-colors ${anoValido === a ? "border-[var(--accent)] bg-[var(--accent)]/15 text-[var(--text)]" : "border-[var(--line)] text-[var(--muted)] hover:text-[var(--text)]"}`}>
            {a === "sempre" ? "Desde o começo" : a}
          </button>
        ))}
      </div>

      <div className="mb-3 flex items-baseline justify-between gap-3 rounded-xl bg-[var(--bg)] px-4 py-3">
        <span className="text-xs font-semibold uppercase tracking-wide text-[var(--muted)]">
          {tipo === "entrada" ? "Total recebido" : "Total de saídas"} · {anoValido === "sempre" ? "desde o começo" : anoValido}
        </span>
        <span className="text-lg font-black" style={{ color: cor }}>{brl(total)}</span>
      </div>

      <ul className="flex flex-col gap-1">
        {pag.pageItems.map((l) => (
          <li key={l.id} className="flex items-center gap-1">
            <button onClick={() => (l.id === "__imposto" ? onImposto() : onAbrir(l.id))}
              className={`flex min-w-0 flex-1 items-center gap-3 rounded-xl px-2 py-2.5 text-left transition-colors hover:bg-white/5 ${l.fora || !l.valor ? "opacity-45" : ""}`}>
              <span className="h-3 w-3 shrink-0 rounded-full" style={{ background: l.cor }} />
              <span className="min-w-0 flex-1">
                <span className={`flex items-baseline justify-between gap-3 ${l.fora ? "line-through" : ""}`}>
                  <span className="truncate font-semibold">{l.nome}</span>
                  <span className="shrink-0 font-bold">{brl(l.valor)}</span>
                </span>
                <span className="mt-1.5 flex items-center gap-2">
                  <span className="h-1.5 flex-1 overflow-hidden rounded-full bg-[var(--bg)]">
                    {!l.fora && <span className="block h-full rounded-full" style={{ width: `${(l.valor / max) * 100}%`, background: l.cor }} />}
                  </span>
                  <span className="w-24 shrink-0 text-right text-[11px] text-[var(--muted)]">
                    {l.fora ? "fora da soma" : <>{total ? `${((l.valor / total) * 100).toFixed(1).replace(".", ",")}%` : "0%"} · {l.n} {l.id === "__imposto" ? (l.n === 1 ? "mês" : "meses") : "lanç."}</>}
                  </span>
                </span>
              </span>
              <ChevronRight className="h-4 w-4 shrink-0 text-[var(--muted)]" />
            </button>
            {l.id !== "__imposto" && (
              <button onClick={() => onAlternar(l.id)} title={l.fora ? "Voltar a somar essa categoria" : "Tirar da soma (os lançamentos continuam)"}
                aria-label={l.fora ? `Somar ${l.nome} de novo` : `Tirar ${l.nome} da soma`}
                className={`grid h-9 w-9 shrink-0 place-items-center rounded-lg transition-colors hover:bg-white/5 ${l.fora ? "text-[var(--out)]" : "text-[var(--muted)] hover:text-[var(--text)]"}`}>
                {l.fora ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            )}
            {l.id === "__imposto" && <span className="w-9 shrink-0" />}
          </li>
        ))}
      </ul>
      <Pagination page={pag.page} pageCount={pag.pageCount} total={pag.total} pageSize={pag.pageSize} setPage={pag.setPage} className="mt-4" />
      <p className="mt-3 text-center text-[11px] text-[var(--muted)]">Clique numa categoria pra ver mês a mês, por ano e os lançamentos dela. No olhinho ela sai da soma (os lançamentos continuam).</p>
      </>}
    </section>
  );
}
