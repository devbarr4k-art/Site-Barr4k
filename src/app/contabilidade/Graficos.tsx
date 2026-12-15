"use client";

import { useState } from "react";
import { ChevronRight } from "lucide-react";
import { brl, brlCurto } from "@/lib/contabilidade/types";

export type Fatia = { id: string; nome: string; cor: string; valor: number };

/** Pizza (rosca) com legenda: valor e % de cada fatia. Passar o dedo/mouse destaca a fatia. */
export function Pizza({ titulo, fatias, total, vazio, onAbrir, centro }: {
  titulo: string; fatias: Fatia[]; total: number; vazio: string; onAbrir?: (id: string) => void;
  centro?: { rotulo: string; valor: number; cor?: string }; // o que mostra no meio no lugar do total
}) {
  const [ativa, setAtiva] = useState<string | null>(null);
  const R = 42, C = 2 * Math.PI * R;
  let acc = 0;
  const sel = fatias.find((f) => f.id === ativa);

  return (
    <div className="flex flex-col gap-5 @md:flex-row @md:items-center">
      <div className="relative mx-auto h-44 w-44 shrink-0">
        <svg viewBox="0 0 100 100" className="h-full w-full -rotate-90" role="img" aria-label={titulo}>
          <circle cx="50" cy="50" r={R} fill="none" stroke="var(--line)" strokeWidth="12" />
          {total > 0 &&
            fatias.map((f) => {
              const parte = (f.valor / total) * C;
              const el = (
                <circle
                  key={f.id}
                  cx="50" cy="50" r={R} fill="none" stroke={f.cor}
                  strokeWidth={ativa === f.id ? 15 : 12}
                  // 1px de folga entre fatias (fica a cor do fundo entre elas)
                  strokeDasharray={`${Math.max(0, parte - (fatias.length > 1 ? 0.8 : 0))} ${C}`}
                  strokeDashoffset={-acc}
                  opacity={ativa && ativa !== f.id ? 0.35 : 1}
                  className="cursor-pointer transition-all duration-200"
                  onMouseEnter={() => setAtiva(f.id)}
                  onMouseLeave={() => setAtiva(null)}
                  onClick={() => (onAbrir ? onAbrir(f.id) : setAtiva(ativa === f.id ? null : f.id))}
                />
              );
              acc += parte;
              return el;
            })}
        </svg>
        <div className="pointer-events-none absolute inset-0 grid place-items-center text-center">
          <div>
            <div className="max-w-28 truncate text-[11px] uppercase tracking-wide text-[var(--muted)]">{sel ? sel.nome : centro ? centro.rotulo : "Total"}</div>
            <div className="text-lg font-black" style={!sel && centro?.cor ? { color: centro.cor } : undefined}>{brlCurto(sel ? sel.valor : centro ? centro.valor : total)}</div>
            {sel && total > 0 && <div className="text-xs text-[var(--muted)]">{pct(sel.valor, total)}</div>}
          </div>
        </div>
      </div>
      {fatias.length === 0 ? (
        <p className="text-center text-sm text-[var(--muted)] @md:flex-1 @md:text-left">{vazio}</p>
      ) : (
        <ul className="flex flex-1 flex-col gap-1.5 text-sm">
          {fatias.map((f) => (
            <li key={f.id} onMouseEnter={() => setAtiva(f.id)} onMouseLeave={() => setAtiva(null)}>
              {(() => {
                const conteudo = (
                  <>
                    <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: f.cor }} />
                    <span className="min-w-0 flex-1 truncate">{f.nome}</span>
                    <span className="text-[var(--muted)]">{brl(f.valor)}</span>
                    <span className="w-12 text-right font-bold">{pct(f.valor, total)}</span>
                    {onAbrir && <ChevronRight className="-mr-1 h-4 w-4 shrink-0 text-[var(--muted)]" />}
                  </>
                );
                const cls = `flex w-full items-center gap-2.5 rounded-lg px-2 py-1.5 text-left transition-colors ${ativa === f.id ? "bg-white/5" : ""}`;
                return onAbrir
                  ? <button type="button" onClick={() => onAbrir(f.id)} title="Ver o total de sempre" className={cls}>{conteudo}</button>
                  : <div className={cls}>{conteudo}</div>;
              })()}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

export const pct = (v: number, t: number) => (t > 0 ? `${((v / t) * 100).toLocaleString("pt-BR", { maximumFractionDigits: v / t < 0.1 ? 1 : 0 })}%` : "0%");

export type Barra = { chave: string; rotulo: string; entradas: number; saidas: number; imposto: number };

/** Barras por mês: recebido (verde) × saídas (vermelho). Clicar no mês abre ele. */
export function Barras({ dados, ativo, onEscolher }: { dados: Barra[]; ativo?: string; onEscolher?: (chave: string) => void }) {
  const max = Math.max(1, ...dados.flatMap((d) => [d.entradas, d.saidas]));
  return (
    <div>
      <div className="flex h-44 items-end gap-1.5 sm:gap-3">
        {dados.map((d) => (
          <button
            key={d.chave}
            onClick={() => onEscolher?.(d.chave)}
            title={`${d.rotulo}: recebido ${brl(d.entradas)} · saídas ${brl(d.saidas)}${d.imposto ? ` (com ${brl(d.imposto)} de imposto)` : ""}`}
            className={`group flex h-full flex-1 flex-col justify-end rounded-lg px-0.5 pt-2 transition-colors hover:bg-white/5 ${ativo === d.chave ? "bg-white/[.06]" : ""}`}
          >
            <div className="flex h-full items-end justify-center gap-[3px]">
              <span className="w-full max-w-4 rounded-t-[4px] bg-[var(--in)] transition-all" style={{ height: `${(d.entradas / max) * 100}%`, minHeight: d.entradas ? 3 : 0 }} />
              <span className="w-full max-w-4 rounded-t-[4px] bg-[var(--out)] transition-all" style={{ height: `${(d.saidas / max) * 100}%`, minHeight: d.saidas ? 3 : 0 }} />
            </div>
          </button>
        ))}
      </div>
      <div className="mt-2 flex gap-1.5 sm:gap-3">
        {dados.map((d) => (
          <span key={d.chave} className={`flex-1 text-center text-[10px] uppercase sm:text-xs ${ativo === d.chave ? "font-bold text-[var(--text)]" : "text-[var(--muted)]"}`}>
            {d.rotulo}
          </span>
        ))}
      </div>
    </div>
  );
}
