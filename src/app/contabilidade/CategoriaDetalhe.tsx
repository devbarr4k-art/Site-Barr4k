"use client";

import { useEffect, useMemo } from "react";
import { Paperclip, X } from "lucide-react";
import Pagination, { usePagination } from "@/components/ui/Pagination";
import { brl, brlCurto, CONTAS, type Categoria, type Lancamento } from "@/lib/contabilidade/types";
import { MESES, MESES_CURTO } from "./periodo";

const dataBR = (iso: string) => iso.split("-").reverse().join("/");
const somaMes = (mes: string, n: number) => {
  const d = new Date(Number(mes.slice(0, 4)), Number(mes.slice(5, 7)) - 1 + n, 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
};

/**
 * Clicou numa categoria: quanto entrou (ou saiu) nela desde o começo, mês a mês,
 * por ano, por conta e os lançamentos dela. Não depende do período escolhido no painel.
 */
export default function CategoriaDetalhe({ categoria, lancamentos, hoje, onFechar, onAbrir }: {
  categoria: Categoria;
  lancamentos: Lancamento[]; // todos (de todas as datas); o filtro de conta do painel já vem aplicado
  hoje: string;
  onFechar: () => void;
  onAbrir: (l: Lancamento) => void;
}) {
  const entrada = categoria.tipo === "entrada";
  const cor = entrada ? "var(--in)" : "var(--out)";

  const ls = useMemo(
    () => lancamentos.filter((l) => l.categoria === categoria.id).sort((a, b) => b.data.localeCompare(a.data) || b.criadoEm.localeCompare(a.criadoEm)),
    [lancamentos, categoria.id],
  );
  const total = ls.reduce((a, l) => a + l.valor, 0);
  const primeiro = ls.length ? ls[ls.length - 1].data : "";

  const porMes = useMemo(() => {
    const m = new Map<string, number>();
    for (const l of ls) m.set(l.data.slice(0, 7), (m.get(l.data.slice(0, 7)) ?? 0) + l.valor);
    return m;
  }, [ls]);
  const porAno = useMemo(() => {
    const m = new Map<string, number>();
    for (const l of ls) m.set(l.data.slice(0, 4), (m.get(l.data.slice(0, 4)) ?? 0) + l.valor);
    return [...m.entries()].sort((a, b) => b[0].localeCompare(a[0]));
  }, [ls]);
  const porConta = (["pj", "pf"] as const).map((k) => ({ k, v: ls.filter((l) => l.conta === k).reduce((a, l) => a + l.valor, 0) })).filter((x) => x.v > 0);

  // média por mês: do primeiro lançamento até o mês atual (ou o último lançamento, se for no futuro)
  const mesHoje = hoje.slice(0, 7);
  const ultimoMes = ls.length && ls[0].data.slice(0, 7) > mesHoje ? ls[0].data.slice(0, 7) : mesHoje;
  const nMeses = primeiro ? (Number(ultimoMes.slice(0, 4)) - Number(primeiro.slice(0, 4))) * 12 + Number(ultimoMes.slice(5, 7)) - Number(primeiro.slice(5, 7)) + 1 : 0;
  const media = nMeses > 0 ? Math.round(total / nMeses) : 0;
  const melhor = [...porMes.entries()].sort((a, b) => b[1] - a[1])[0];

  // barras dos últimos 12 meses
  const barras = Array.from({ length: 12 }, (_, i) => {
    const k = somaMes(ultimoMes, i - 11);
    return { k, v: porMes.get(k) ?? 0 };
  });
  const max = Math.max(1, ...barras.map((b) => b.v));

  const pag = usePagination(ls, 8);

  useEffect(() => {
    const esc = (e: KeyboardEvent) => e.key === "Escape" && !document.querySelector('[class*="z-[300]"]') && onFechar();
    window.addEventListener("keydown", esc);
    document.body.style.overflow = "hidden";
    return () => { window.removeEventListener("keydown", esc); document.body.style.overflow = ""; };
  }, [onFechar]);

  return (
    <div className="fixed inset-0 z-[70] flex items-end justify-center bg-black/70 backdrop-blur-sm sm:items-center sm:p-4" onMouseDown={(e) => e.target === e.currentTarget && onFechar()}>
      <div className="ct flex max-h-[94svh] w-full max-w-lg flex-col overflow-hidden rounded-t-3xl border border-[var(--line)] !bg-[var(--card)] sm:rounded-3xl" translate="no">
        <div className="flex items-center justify-between gap-3 border-b border-[var(--line)] px-5 py-4">
          <h2 className="ct-title flex min-w-0 items-center gap-2.5 text-lg">
            <span className="h-3 w-3 shrink-0 rounded-full" style={{ background: categoria.cor }} />
            <span className="truncate">{categoria.nome}</span>
          </h2>
          <button type="button" onClick={onFechar} className="grid h-9 w-9 shrink-0 place-items-center rounded-lg text-[var(--muted)] hover:bg-white/5" aria-label="Fechar"><X className="h-5 w-5" /></button>
        </div>

        <div className="flex flex-col gap-5 overflow-y-auto px-5 py-5" data-lenis-prevent>
          {/* Total de sempre */}
          <div>
            <div className="text-xs font-semibold uppercase tracking-wide text-[var(--muted)]">{entrada ? "Total recebido desde o começo" : "Total gasto desde o começo"}</div>
            <div className="mt-1 text-3xl font-black sm:text-4xl" style={{ color: cor }}>{brl(total)}</div>
            <div className="mt-1 text-xs text-[var(--muted)]">
              {ls.length ? <>{ls.length} {ls.length === 1 ? "lançamento" : "lançamentos"} · desde {dataBR(primeiro)}</> : "Nada lançado nessa categoria ainda."}
            </div>
          </div>

          {ls.length > 0 && (
            <>
              <div className="grid grid-cols-2 gap-2">
                <div className="rounded-xl bg-[var(--bg)] p-3">
                  <div className="text-[11px] uppercase tracking-wide text-[var(--muted)]">Média por mês</div>
                  <div className="mt-0.5 font-bold">{brl(media)}</div>
                </div>
                <div className="rounded-xl bg-[var(--bg)] p-3">
                  <div className="text-[11px] uppercase tracking-wide text-[var(--muted)]">Melhor mês</div>
                  <div className="mt-0.5 font-bold">{brl(melhor[1])}</div>
                  <div className="text-[11px] text-[var(--muted)]">{MESES[Number(melhor[0].slice(5, 7)) - 1]} {melhor[0].slice(0, 4)}</div>
                </div>
              </div>

              {/* Últimos 12 meses */}
              <div>
                <div className="mb-2 text-xs font-semibold uppercase tracking-wide text-[var(--muted)]">Últimos 12 meses</div>
                <div className="flex h-24 items-end gap-1">
                  {barras.map((b) => (
                    <div key={b.k} className="flex h-full flex-1 flex-col justify-end" title={`${MESES[Number(b.k.slice(5, 7)) - 1]} ${b.k.slice(0, 4)}: ${brl(b.v)}`}>
                      <span className="w-full rounded-t-[3px]" style={{ height: `${(b.v / max) * 100}%`, minHeight: b.v ? 3 : 0, background: categoria.cor }} />
                    </div>
                  ))}
                </div>
                <div className="mt-1 flex gap-1">
                  {barras.map((b) => <span key={b.k} className="flex-1 text-center text-[9px] uppercase text-[var(--muted)]">{MESES_CURTO[Number(b.k.slice(5, 7)) - 1].slice(0, 3)}</span>)}
                </div>
              </div>

              {/* Por ano e por conta */}
              <div className="flex flex-wrap gap-2 text-xs">
                {porAno.map(([a, v]) => (
                  <span key={a} className="rounded-lg bg-[var(--bg)] px-2.5 py-1.5"><span className="text-[var(--muted)]">{a}:</span> <b>{brlCurto(v)}</b></span>
                ))}
                {porConta.length > 1 && porConta.map(({ k, v }) => (
                  <span key={k} className="rounded-lg border border-[var(--line)] px-2.5 py-1.5"><span className="text-[var(--muted)]">{CONTAS[k].curto}:</span> <b>{brlCurto(v)}</b></span>
                ))}
              </div>

              {/* Lançamentos */}
              <div>
                <div className="mb-2 text-xs font-semibold uppercase tracking-wide text-[var(--muted)]">Lançamentos</div>
                <ul className="flex flex-col gap-1">
                  {pag.pageItems.map((l) => (
                    <li key={l.id}>
                      <button onClick={() => onAbrir(l)} className="flex w-full items-center gap-3 rounded-lg px-2 py-2 text-left hover:bg-white/5">
                        <span className="w-20 shrink-0 text-xs text-[var(--muted)]">{dataBR(l.data)}</span>
                        <span className="min-w-0 flex-1 truncate text-sm">
                          {l.descricao || l.origem || CONTAS[l.conta].curto}
                          {l.comprovante && <Paperclip className="ml-1 inline h-3 w-3 text-[var(--muted)]" />}
                        </span>
                        <span className="shrink-0 text-sm font-bold" style={{ color: cor }}>{entrada ? "+" : "−"} {brl(l.valor)}</span>
                      </button>
                    </li>
                  ))}
                </ul>
                <Pagination page={pag.page} pageCount={pag.pageCount} total={pag.total} pageSize={pag.pageSize} setPage={pag.setPage} className="mt-3" />
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
