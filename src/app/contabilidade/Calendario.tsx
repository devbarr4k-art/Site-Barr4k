"use client";

import { useEffect, useRef, useState } from "react";
import { CalendarDays, ChevronLeft, ChevronRight } from "lucide-react";
import { faixaAno, faixaMes, iso, MESES, nomeFaixa, paraData, somaDias, type Faixa } from "./periodo";

const SEMANA = ["D", "S", "T", "Q", "Q", "S", "S"];

/**
 * Ícone de calendário que abre um calendário pra escolher um intervalo de dias:
 * 1º clique = dia inicial, 2º clique = dia final (pode ser o mesmo dia). Atalhos prontos em cima.
 */
export default function Calendario({ valor, hoje, onAplicar, titulo, alinhar = "esquerda" }: {
  valor: Faixa;
  hoje: string;
  onAplicar: (f: Faixa) => void;
  titulo: string;
  alinhar?: "esquerda" | "direita";
}) {
  const [aberto, setAberto] = useState(false);
  const [de, setDe] = useState<string | null>(valor.de);
  const [ate, setAte] = useState<string | null>(valor.ate);
  const [passando, setPassando] = useState<string | null>(null);
  const [vista, setVista] = useState(() => { const d = paraData(valor.ate); return { ano: d.getFullYear(), mes: d.getMonth() }; });
  const caixa = useRef<HTMLDivElement>(null);

  const abrir = () => {
    setDe(valor.de);
    setAte(valor.ate);
    const d = paraData(valor.ate);
    setVista({ ano: d.getFullYear(), mes: d.getMonth() });
    setAberto(true);
  };

  // fecha ao clicar fora ou no Esc
  useEffect(() => {
    if (!aberto) return;
    const fora = (e: MouseEvent) => caixa.current && !caixa.current.contains(e.target as Node) && setAberto(false);
    const esc = (e: KeyboardEvent) => e.key === "Escape" && setAberto(false);
    document.addEventListener("mousedown", fora);
    window.addEventListener("keydown", esc);
    return () => { document.removeEventListener("mousedown", fora); window.removeEventListener("keydown", esc); };
  }, [aberto]);

  const clicar = (dia: string) => {
    if (!de || ate) { setDe(dia); setAte(null); return; } // começa um intervalo novo
    if (dia < de) { setAte(de); setDe(dia); } else setAte(dia);
  };

  const aplicar = (f: Faixa) => { onAplicar(f); setAberto(false); };

  const andarVista = (n: number) => setVista((v) => { const d = new Date(v.ano, v.mes + n, 1); return { ano: d.getFullYear(), mes: d.getMonth() }; });

  // grade do mês (começa no domingo)
  const primeiro = new Date(vista.ano, vista.mes, 1);
  const inicioGrade = somaDias(iso(primeiro), -primeiro.getDay());
  const dias = Array.from({ length: 42 }, (_, i) => somaDias(inicioGrade, i));
  const fim = ate ?? (de && passando ? passando : de);
  const [a, b] = de && fim ? (fim < de ? [fim, de] : [de, fim]) : [null, null];

  const hojeD = paraData(hoje);
  const atalhos: [string, Faixa][] = [
    ["Hoje", { de: hoje, ate: hoje }],
    ["Últimos 7 dias", { de: somaDias(hoje, -6), ate: hoje }],
    ["Últimos 30 dias", { de: somaDias(hoje, -29), ate: hoje }],
    ["Este mês", faixaMes(hojeD.getFullYear(), hojeD.getMonth())],
    ["Mês passado", faixaMes(hojeD.getFullYear(), hojeD.getMonth() - 1)],
    ["Este ano", faixaAno(hojeD.getFullYear())],
  ];

  return (
    <div ref={caixa} className="relative">
      <button type="button" onClick={() => (aberto ? setAberto(false) : abrir())} aria-label={titulo} title={titulo}
        className={`grid h-8 w-8 place-items-center rounded-lg transition-colors hover:bg-white/5 ${aberto ? "bg-[var(--accent)]/20 text-[var(--accent-2)]" : "text-[var(--muted)] hover:text-[var(--text)]"}`}>
        <CalendarDays className="h-4 w-4" />
      </button>

      {aberto && (
        <div className={`fixed inset-x-3 bottom-3 z-[80] rounded-2xl border border-[var(--line)] bg-[var(--card-2)] p-4 shadow-[0_20px_60px_rgba(0,0,0,.6)] sm:absolute sm:inset-x-auto sm:bottom-auto sm:top-11 sm:w-[340px] ${alinhar === "direita" ? "sm:right-0" : "sm:left-0"}`}>
          <div className="mb-3 text-xs font-semibold uppercase tracking-wide text-[var(--muted)]">{titulo}</div>

          <div className="mb-3 flex flex-wrap gap-1.5">
            {atalhos.map(([nome, f]) => (
              <button key={nome} type="button" onClick={() => aplicar(f)}
                className="rounded-full border border-[var(--line)] px-2.5 py-1 text-xs text-[var(--muted)] transition-colors hover:border-[var(--accent)] hover:text-[var(--text)]">
                {nome}
              </button>
            ))}
          </div>

          <div className="mb-2 flex items-center justify-between">
            <button type="button" onClick={() => andarVista(-1)} className="grid h-8 w-8 place-items-center rounded-lg hover:bg-white/5" aria-label="Mês anterior"><ChevronLeft className="h-4 w-4" /></button>
            <span className="font-bold capitalize">{MESES[vista.mes]} {vista.ano}</span>
            <button type="button" onClick={() => andarVista(1)} className="grid h-8 w-8 place-items-center rounded-lg hover:bg-white/5" aria-label="Próximo mês"><ChevronRight className="h-4 w-4" /></button>
          </div>

          <div className="grid grid-cols-7 text-center text-[11px] font-semibold text-[var(--muted)]">
            {SEMANA.map((s, i) => <span key={i} className="py-1">{s}</span>)}
          </div>
          <div className="grid grid-cols-7" onMouseLeave={() => setPassando(null)}>
            {dias.map((d) => {
              const doMes = paraData(d).getMonth() === vista.mes;
              const ponta = d === a || d === b;
              const meio = a && b && d > a && d < b;
              return (
                <button key={d} type="button" onClick={() => clicar(d)} onMouseEnter={() => setPassando(d)}
                  className={`relative h-9 text-sm transition-colors
                    ${meio ? "bg-[var(--accent)]/20" : ""}
                    ${d === a && b && a !== b ? "rounded-l-lg bg-[var(--accent)]/20" : ""}
                    ${d === b && a && a !== b ? "rounded-r-lg bg-[var(--accent)]/20" : ""}
                    ${doMes ? "" : "text-[var(--muted)]/50"}`}>
                  <span className={`mx-auto grid h-9 w-9 place-items-center rounded-lg
                    ${ponta ? "bg-[var(--accent)] font-bold text-white" : "hover:bg-white/10"}
                    ${d === hoje && !ponta ? "ring-1 ring-[var(--accent-2)]" : ""}`}>
                    {Number(d.slice(8, 10))}
                  </span>
                </button>
              );
            })}
          </div>

          <div className="mt-3 flex items-center justify-between gap-3 border-t border-[var(--line)] pt-3">
            <span className="text-sm text-[var(--muted)]">
              {de && ate ? <b className="text-[var(--text)]">{nomeFaixa({ de, ate })}</b> : de ? "Agora clique no dia final" : "Clique no dia inicial"}
            </span>
            <div className="flex gap-2">
              <button type="button" onClick={() => setAberto(false)} className="ct-ghost !px-3 !py-1.5 text-sm">Cancelar</button>
              <button type="button" disabled={!de} onClick={() => de && aplicar({ de, ate: ate ?? de })} className="ct-btn !px-3 !py-1.5 text-sm">Aplicar</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
