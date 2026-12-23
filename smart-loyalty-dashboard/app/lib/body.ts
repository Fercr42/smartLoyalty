import type { NextRequest } from "next/server";

// Cuerpo JSON de una petición. Si viene vacío, roto o no es un objeto (null, lista, texto), devuelve {}:
// así cada ruta responde su propio mensaje de error en vez de fallar.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export async function readBody(req: NextRequest | Request): Promise<Record<string, any>> {
  const body = await req.json().catch(() => null);
  return body && typeof body === "object" && !Array.isArray(body) ? body : {};
}
