// Descarga una imagen (logo, portada) y la devuelve como data URI para dibujarla con next/og.
// Si no responde, tarda o no es una imagen, devuelve "": la tarjeta sale sin ella en vez de fallar.
const TYPES = /^image\/(png|jpe?g|gif|svg\+xml)$/; // WebP no: next/og lo dibuja en blanco (el panel ya convierte las fotos al subirlas)
const MAX_BYTES = 8 * 1024 * 1024;

export async function remoteImage(url: string): Promise<string> {
  if (!/^https?:\/\//.test(url)) return "";
  try {
    const res = await fetch(url, { signal: AbortSignal.timeout(8000) });
    const type = (res.headers.get("content-type") ?? "").split(";")[0].trim().toLowerCase();
    if (!res.ok || !TYPES.test(type)) return "";
    const bytes = Buffer.from(await res.arrayBuffer());
    return bytes.length && bytes.length <= MAX_BYTES ? `data:${type};base64,${bytes.toString("base64")}` : "";
  } catch {
    return "";
  }
}
