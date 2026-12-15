"use client";

import { useEffect, useRef, useState } from "react";
import { ChevronLeft, ChevronRight, ClipboardList, FileSpreadsheet, FileText, Paperclip, Trash2, X } from "lucide-react";
import { brl, type Anexo, type Relatorio } from "@/lib/contabilidade/types";
import { enviarComprovante, linkComprovante } from "./comprovante";
import { nomeMes } from "./ImpostoModal";
import { MESES } from "./periodo";

const somaMes = (mes: string, n: number) => {
  const d = new Date(Number(mes.slice(0, 4)), Number(mes.slice(5, 7)) - 1 + n, 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
};
const ehImagem = (c: string) => /\.(jpg|png|webp)$/.test(c);
const ehPlanilha = (c: string) => /\.(xlsx|xls|csv)$/.test(c);

export type ResumoMes = { entradas: number; imposto: number; saidas: number };

/**
 * Relatório do mês: os arquivos que ele quiser guardar daquele mês (relatório do contador,
 * extrato, prints) e anotações. Um por mês, igual ao imposto; salvar de novo substitui.
 */
export default function RelatorioModal({ mesInicial, relatorios, resumoDe, onFechar, onSalvar, onExcluir }: {
  mesInicial: string;
  relatorios: Relatorio[];
  resumoDe: (mes: string) => ResumoMes;
  onFechar: () => void;
  onSalvar: (r: Relatorio) => Promise<void>;
  onExcluir: (mes: string) => Promise<boolean>;
}) {
  const [mes, setMes] = useState(mesInicial);
  const existente = relatorios.find((r) => r.mes === mes);
  const [arquivos, setArquivos] = useState<Anexo[]>([]);
  const [texto, setTexto] = useState("");
  const [enviando, setEnviando] = useState(0); // quantos arquivos ainda subindo
  const [salvando, setSalvando] = useState(false);
  const [erro, setErro] = useState("");
  const arquivoRef = useRef<HTMLInputElement>(null);

  // trocou de mês: carrega o que já tem salvo nele (ou limpa)
  useEffect(() => {
    const r = relatorios.find((x) => x.mes === mes);
    setArquivos(r?.arquivos ?? []);
    setTexto(r?.texto ?? "");
    setErro("");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mes]);

  useEffect(() => {
    const esc = (e: KeyboardEvent) => e.key === "Escape" && !document.querySelector('[class*="z-[300]"]') && onFechar();
    window.addEventListener("keydown", esc);
    document.body.style.overflow = "hidden";
    return () => { window.removeEventListener("keydown", esc); document.body.style.overflow = ""; };
  }, [onFechar]);

  const enviar = async (files: File[]) => {
    setErro("");
    setEnviando((n) => n + files.length);
    for (const f of files) {
      try {
        const caminho = await enviarComprovante(f);
        setArquivos((a) => [...a, { caminho, nome: f.name.slice(0, 120) }]);
      } catch (e) {
        setErro(`${f.name}: ${(e as Error).message}`);
      } finally {
        setEnviando((n) => n - 1);
      }
    }
  };

  const vazio = !arquivos.length && !texto.trim();

  const salvar = async (e: React.FormEvent) => {
    e.preventDefault();
    if (vazio) return setErro("Anexe um arquivo ou escreva alguma coisa.");
    setSalvando(true);
    setErro("");
    try {
      await onSalvar({ mes, arquivos, texto: texto.trim(), criadoEm: existente?.criadoEm ?? "", atualizadoEm: "" });
    } catch (err) {
      setErro((err as Error).message);
      setSalvando(false);
    }
  };

  const excluir = async () => {
    try { if (await onExcluir(mes)) onFechar(); } catch (err) { setErro((err as Error).message); }
  };

  const r = resumoDe(mes);
  const sobrou = r.entradas - r.imposto - r.saidas;

  return (
    <div className="fixed inset-0 z-[70] flex items-end justify-center bg-black/70 backdrop-blur-sm sm:items-center sm:p-4" onMouseDown={(e) => e.target === e.currentTarget && onFechar()}>
      <form onSubmit={salvar} className="ct flex max-h-[94svh] w-full max-w-md flex-col overflow-hidden rounded-t-3xl border border-[var(--line)] !bg-[var(--card)] sm:rounded-3xl" translate="no">
        <div className="flex items-center justify-between border-b border-[var(--line)] px-5 py-4">
          <h2 className="ct-title flex items-center gap-2 text-lg"><ClipboardList className="h-5 w-5 text-[#22d3ee]" /> Relatório do mês</h2>
          <button type="button" onClick={onFechar} className="grid h-9 w-9 place-items-center rounded-lg text-[var(--muted)] hover:bg-white/5" aria-label="Fechar"><X className="h-5 w-5" /></button>
        </div>

        <div className="flex flex-col gap-4 overflow-y-auto px-5 py-5" data-lenis-prevent>
          <div>
            <span className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-[var(--muted)]">Mês do relatório</span>
            <div className="flex items-center justify-between rounded-xl border border-[var(--line)] bg-[var(--bg)] p-1">
              <button type="button" onClick={() => setMes(somaMes(mes, -1))} className="grid h-9 w-9 place-items-center rounded-lg hover:bg-white/5" aria-label="Mês anterior"><ChevronLeft className="h-4 w-4" /></button>
              <span className="font-bold capitalize">{nomeMes(mes)}</span>
              <button type="button" onClick={() => setMes(somaMes(mes, 1))} className="grid h-9 w-9 place-items-center rounded-lg hover:bg-white/5" aria-label="Próximo mês"><ChevronRight className="h-4 w-4" /></button>
            </div>
          </div>

          {/* Números do mês, pra conferir com o relatório */}
          <div className="grid grid-cols-2 gap-2 text-sm">
            {([["Recebido", r.entradas, "var(--in)"], ["Imposto", r.imposto, "#e879f9"], ["Saídas", r.saidas, "var(--out)"], ["Sobrou", sobrou, "var(--accent-2)"]] as const).map(([n, v, c]) => (
              <div key={n} className="rounded-xl bg-[var(--bg)] px-3 py-2">
                <div className="text-[11px] uppercase tracking-wide text-[var(--muted)]">{n}</div>
                <div className="font-bold" style={{ color: c }}>{brl(v)}</div>
              </div>
            ))}
          </div>

          <div>
            <span className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-[var(--muted)]">Arquivos <span className="normal-case tracking-normal">(PDF, foto, planilha · até 4 MB cada)</span></span>
            <input ref={arquivoRef} type="file" multiple className="hidden"
              accept="image/*,application/pdf,.xlsx,.xls,.csv,.docx"
              onChange={(e) => { const fs = [...(e.target.files ?? [])]; if (fs.length) enviar(fs); e.target.value = ""; }} />
            {arquivos.length > 0 && (
              <ul className="mb-2 flex flex-col gap-1.5">
                {arquivos.map((a) => (
                  <li key={a.caminho} className="flex items-center gap-3 rounded-xl border border-[var(--line)] bg-[var(--bg)] p-2">
                    {ehImagem(a.caminho) ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={linkComprovante(a.caminho)} alt="" className="h-10 w-10 rounded-lg object-cover" />
                    ) : (
                      <span className="grid h-10 w-10 shrink-0 place-items-center rounded-lg bg-[var(--card-2)] text-[var(--muted)]">
                        {ehPlanilha(a.caminho) ? <FileSpreadsheet className="h-5 w-5" /> : <FileText className="h-5 w-5" />}
                      </span>
                    )}
                    <a href={linkComprovante(a.caminho)} target="_blank" rel="noreferrer" className="min-w-0 flex-1 truncate text-sm text-[var(--accent-2)] hover:underline">{a.nome}</a>
                    <button type="button" onClick={() => setArquivos((x) => x.filter((y) => y.caminho !== a.caminho))}
                      className="grid h-8 w-8 shrink-0 place-items-center rounded-lg text-[var(--muted)] hover:bg-white/5 hover:text-[var(--out)]" aria-label={`Tirar ${a.nome}`}><X className="h-4 w-4" /></button>
                  </li>
                ))}
              </ul>
            )}
            <button type="button" disabled={arquivos.length >= 20} onClick={() => arquivoRef.current?.click()}
              className="flex w-full items-center justify-center gap-2 rounded-xl border border-dashed border-[var(--line)] py-4 text-sm text-[var(--muted)] transition-colors hover:border-[var(--accent)] hover:text-[var(--text)] disabled:opacity-60">
              <Paperclip className="h-4 w-4" /> {enviando ? `Enviando ${enviando} arquivo${enviando > 1 ? "s" : ""}...` : arquivos.length ? "Anexar mais" : "Anexar relatório"}
            </button>
          </div>

          <label className="block">
            <span className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-[var(--muted)]">Anotações <span className="normal-case tracking-normal">(opcional)</span></span>
            <textarea value={texto} onChange={(e) => setTexto(e.target.value)} maxLength={5000} rows={4} className="ct-field resize-y"
              placeholder="Como foi o mês, o que o contador falou, o que lembrar..." />
          </label>
        </div>

        <div className="flex flex-col gap-2 border-t border-[var(--line)] px-5 py-4">
          {erro && <p className="text-sm text-[var(--out)]">{erro}</p>}
          <div className="flex gap-2">
            {existente && (
              <button type="button" onClick={excluir} className="ct-ghost !px-3 text-[var(--out)]" aria-label="Excluir relatório do mês"><Trash2 className="h-4 w-4" /></button>
            )}
            <button disabled={salvando || enviando > 0 || vazio} className="ct-btn flex-1 py-3.5">
              {salvando ? "Salvando..." : `${existente ? "Salvar" : "Adicionar"} relatório de ${MESES[Number(mes.slice(5, 7)) - 1]}`}
            </button>
          </div>
        </div>
      </form>
    </div>
  );
}
