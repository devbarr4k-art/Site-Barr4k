// Envio de comprovante (foto ou PDF) usado no formulário de lançamento e no de imposto.

export const centavosParaCampo = (c?: number) => (c ? (c / 100).toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : "");
export const linkComprovante = (c: string) => `/api/contabilidade/comprovante?c=${encodeURIComponent(c)}`;

/** Reduz a foto (máx. 1600 px, JPEG) antes de enviar: comprovante continua legível e sobe rápido. */
async function reduzirImagem(file: File): Promise<Blob> {
  if (!file.type.startsWith("image/") || file.type === "image/gif") return file;
  const img = await createImageBitmap(file).catch(() => null);
  if (!img) return file;
  const escala = Math.min(1, 1600 / Math.max(img.width, img.height));
  const cv = document.createElement("canvas");
  cv.width = Math.round(img.width * escala);
  cv.height = Math.round(img.height * escala);
  const ctx = cv.getContext("2d")!;
  ctx.fillStyle = "#fff"; // PNG transparente não fica preto
  ctx.fillRect(0, 0, cv.width, cv.height);
  ctx.drawImage(img, 0, 0, cv.width, cv.height);
  return new Promise((ok) => cv.toBlob((b) => ok(b ?? file), "image/jpeg", 0.85));
}

/** Sobe o arquivo e devolve o caminho dele no bucket privado */
export async function enviarComprovante(file: File): Promise<string> {
  const fd = new FormData();
  fd.append("arquivo", await reduzirImagem(file));
  const res = await fetch("/api/contabilidade/comprovante", { method: "POST", body: fd });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(json.error || (res.status === 413 ? "Arquivo grande demais (máx. 4 MB)." : "Não consegui enviar o arquivo."));
  return json.caminho as string;
}
