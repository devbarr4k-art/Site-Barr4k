"use client";

import { useEffect, useRef, useState } from "react";
import { ChevronLeft, ChevronRight, FileText, Paperclip, Receipt, Trash2, X } from "lucide-react";
import { brl, ehData, lerValor, type Imposto } from "@/lib/contabilidade/types";
import { centavosParaCampo, enviarComprovante, linkComprovante } from "./comprovante";
import { MESES } from "./periodo";

const somaMes = (mes: string, n: number) => {
  const d = new Date(Number(mes.slice(0, 4)), Number(mes.slice(5, 7)) - 1 + n, 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
};
export const nomeMes = (mes: string) => `${MESES[Number(mes.slice(5, 7)) - 1]} ${mes.slice(0, 4)}`;

/**
 * Imposto do mês: ele paga tudo de uma vez, então é um valor só por mês
 * (salvar de novo o mesmo mês substitui). Comprovante e dia do pagamento são opcionais.
 */
export default function ImpostoModal({ mesInicial, impostos, hoje, onFechar, onSalvar, onExcluir }: {
  mesInicial: string;
  impostos: Imposto[];
  hoje: string;
  onFechar: () => void;
  onSalvar: (i: Imposto) => Promise<void>;
  onExcluir: (mes: string) => Promise<boolean>;
}) {
  const [mes, setMes] = useState(mesInicial);
  const existente = impostos.find((i) => i.mes === mes);
  // três partes; o total delas é o que sai do caixa no mês
  const [partes, setPartes] = useState({ impostos: "", honorarios: "", inss: "" });
  const [pagoEm, setPagoEm] = useState(hoje);
  const [comprovante, setComprovante] = useState("");
  const [obs, setObs] = useState("");
  const [enviando, setEnviando] = useState(false);
  const [salvando, setSalvando] = useState(false);
  const [erro, setErro] = useState("");
  const valorRef = useRef<HTMLInputElement>(null);
  const arquivoRef = useRef<HTMLInputElement>(null);

  // trocou de mês: carrega o que já tem salvo nele (ou limpa)
  useEffect(() => {
    const e = impostos.find((i) => i.mes === mes);
    setPartes({ impostos: centavosParaCampo(e?.impostos), honorarios: centavosParaCampo(e?.honorarios), inss: centavosParaCampo(e?.inss) });
    setPagoEm(e?.pagoEm || hoje);
    setComprovante(e?.comprovante ?? "");
    setObs(e?.obs ?? "");
    setErro("");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mes]);

  useEffect(() => {
    const t = setTimeout(() => valorRef.current?.focus(), 80);
    const esc = (e: KeyboardEvent) => e.key === "Escape" && !document.querySelector('[class*="z-[300]"]') && onFechar();
    window.addEventListener("keydown", esc);
    document.body.style.overflow = "hidden";
    return () => { clearTimeout(t); window.removeEventListener("keydown", esc); document.body.style.overflow = ""; };
  }, [onFechar]);

  const vImpostos = lerValor(partes.impostos) ?? 0, vHonorarios = lerValor(partes.honorarios) ?? 0, vInss = lerValor(partes.inss) ?? 0;
  const v = vImpostos + vHonorarios + vInss;

  const enviarArquivo = async (file: File) => {
    setErro("");
    setEnviando(true);
    try { setComprovante(await enviarComprovante(file)); } catch (e) { setErro((e as Error).message); } finally { setEnviando(false); }
  };

  const salvar = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!v) return setErro("Coloque pelo menos um valor.");
    setSalvando(true);
    setErro("");
    try {
      await onSalvar({ mes, valor: v, impostos: vImpostos, honorarios: vHonorarios, inss: vInss, pagoEm: ehData(pagoEm) ? pagoEm : "", comprovante, obs, criadoEm: existente?.criadoEm ?? "" });
    } catch (err) {
      setErro((err as Error).message);
      setSalvando(false);
    }
  };

  const excluir = async () => {
    try { if (await onExcluir(mes)) onFechar(); } catch (err) { setErro((err as Error).message); }
  };

  return (
    <div className="fixed inset-0 z-[70] flex items-end justify-center bg-black/70 backdrop-blur-sm sm:items-center sm:p-4" onMouseDown={(e) => e.target === e.currentTarget && onFechar()}>
      <form onSubmit={salvar} className="ct flex max-h-[94svh] w-full max-w-md flex-col overflow-hidden rounded-t-3xl border border-[var(--line)] !bg-[var(--card)] sm:rounded-3xl" translate="no">
        <div className="flex items-center justify-between border-b border-[var(--line)] px-5 py-4">
          <h2 className="ct-title flex items-center gap-2 text-lg"><Receipt className="h-5 w-5 text-[#e879f9]" /> Imposto do mês</h2>
          <button type="button" onClick={onFechar} className="grid h-9 w-9 place-items-center rounded-lg text-[var(--muted)] hover:bg-white/5" aria-label="Fechar"><X className="h-5 w-5" /></button>
        </div>

        <div className="flex flex-col gap-4 overflow-y-auto px-5 py-5" data-lenis-prevent>
          <div>
            <span className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-[var(--muted)]">Mês do imposto</span>
            <div className="flex items-center justify-between rounded-xl border border-[var(--line)] bg-[var(--bg)] p-1">
              <button type="button" onClick={() => setMes(somaMes(mes, -1))} className="grid h-9 w-9 place-items-center rounded-lg hover:bg-white/5" aria-label="Mês anterior"><ChevronLeft className="h-4 w-4" /></button>
              <span className="font-bold capitalize">{nomeMes(mes)}</span>
              <button type="button" onClick={() => setMes(somaMes(mes, 1))} className="grid h-9 w-9 place-items-center rounded-lg hover:bg-white/5" aria-label="Próximo mês"><ChevronRight className="h-4 w-4" /></button>
            </div>
            <span className="mt-1.5 block text-xs text-[var(--muted)]">
              Imposto das notas da BARR4K PRODUÇÕES LTDA. {existente ? <>Já tem <b className="text-[var(--text)]">{brl(existente.valor)}</b> lançado nesse mês. Salvar troca o valor.</> : "Um por mês: Impostos + Honorários + INSS, o total conta como saída."}
            </span>
          </div>

          {([["impostos", "Impostos", vImpostos], ["honorarios", "Honorários", vHonorarios], ["inss", "INSS", vInss]] as const).map(([k, nome, val], i) => (
            <label key={k} className="block">
              <span className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-[var(--muted)]">{nome}</span>
              <div className="flex items-center gap-2 rounded-xl border border-[var(--line)] bg-[var(--bg)] px-4 focus-within:border-[var(--accent)]">
                <span className="text-base font-bold text-[var(--muted)]">R$</span>
                <input ref={i === 0 ? valorRef : undefined} inputMode="decimal" value={partes[k]} placeholder="0,00"
                  onChange={(e) => { const x = e.target.value.replace(/[^\d.,]/g, ""); setPartes((p) => ({ ...p, [k]: x })); }}
                  onBlur={() => val && setPartes((p) => ({ ...p, [k]: centavosParaCampo(val) }))}
                  className="w-full bg-transparent py-2.5 text-xl font-black text-[#e879f9] outline-none" />
              </div>
            </label>
          ))}
          <div className="flex items-center justify-between rounded-xl border border-[#e879f9]/30 bg-[#e879f9]/10 px-4 py-3">
            <span className="text-xs font-semibold uppercase tracking-wide text-[#f0abfc]">Total (sai como saída)</span>
            <span className="text-2xl font-black text-[#e879f9]">{brl(v)}</span>
          </div>

          <label className="block">
            <span className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-[var(--muted)]">Pago em</span>
            <input type="date" value={pagoEm} onChange={(e) => setPagoEm(e.target.value)} className="ct-field" />
          </label>

          <div>
            <span className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-[var(--muted)]">Comprovante <span className="normal-case tracking-normal">(foto ou PDF)</span></span>
            <input ref={arquivoRef} type="file" accept="image/*,application/pdf" className="hidden"
              onChange={(e) => { const f = e.target.files?.[0]; if (f) enviarArquivo(f); e.target.value = ""; }} />
            {comprovante ? (
              <div className="flex items-center gap-3 rounded-xl border border-[var(--line)] bg-[var(--bg)] p-2">
                {comprovante.endsWith(".pdf") ? (
                  <span className="grid h-16 w-16 place-items-center rounded-lg bg-[var(--card-2)] text-[var(--muted)]"><FileText className="h-6 w-6" /></span>
                ) : (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={linkComprovante(comprovante)} alt="Comprovante" className="h-16 w-16 rounded-lg object-cover" />
                )}
                <a href={linkComprovante(comprovante)} target="_blank" rel="noreferrer" className="flex-1 text-sm text-[var(--accent-2)] hover:underline">Ver comprovante</a>
                <button type="button" onClick={() => arquivoRef.current?.click()} className="text-sm text-[var(--muted)] hover:text-[var(--text)]">Trocar</button>
                <button type="button" onClick={() => setComprovante("")} className="grid h-8 w-8 place-items-center rounded-lg text-[var(--muted)] hover:bg-white/5 hover:text-[var(--out)]" aria-label="Tirar comprovante"><X className="h-4 w-4" /></button>
              </div>
            ) : (
              <button type="button" disabled={enviando} onClick={() => arquivoRef.current?.click()}
                className="flex w-full items-center justify-center gap-2 rounded-xl border border-dashed border-[var(--line)] py-4 text-sm text-[var(--muted)] transition-colors hover:border-[var(--accent)] hover:text-[var(--text)] disabled:opacity-60">
                <Paperclip className="h-4 w-4" /> {enviando ? "Enviando..." : "Anexar imagem"}
              </button>
            )}
          </div>

          <label className="block">
            <span className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-[var(--muted)]">Observação <span className="normal-case tracking-normal">(opcional)</span></span>
            <textarea value={obs} onChange={(e) => setObs(e.target.value)} maxLength={300} rows={2} className="ct-field resize-none" placeholder="Ex.: DAS, IRPF..." />
          </label>
        </div>

        <div className="flex flex-col gap-2 border-t border-[var(--line)] px-5 py-4">
          {erro && <p className="text-sm text-[var(--out)]">{erro}</p>}
          <div className="flex gap-2">
            {existente && (
              <button type="button" onClick={excluir} className="ct-ghost !px-3 text-[var(--out)]" aria-label="Excluir imposto do mês"><Trash2 className="h-4 w-4" /></button>
            )}
            <button disabled={salvando || enviando || !v} className="ct-btn flex-1 py-3.5">
              {salvando ? "Salvando..." : `${existente ? "Salvar" : "Adicionar"} imposto de ${MESES[Number(mes.slice(5, 7)) - 1]}`}
            </button>
          </div>
        </div>
      </form>
    </div>
  );
}
