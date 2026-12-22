import { NextRequest } from "next/server";
import { walletwalletReady } from "../../../../lib/walletwallet-config";
import { walletwalletSelfTest } from "../../../../lib/walletwallet";
import { publicOrigin } from "../../../../lib/origin";

export const runtime = "nodejs";
export const maxDuration = 60;

// Prueba de WalletWallet: solo existe en la versión de prueba (nunca en producción).
export async function GET(req: NextRequest) {
  if (process.env.VERCEL_ENV === "production") return new Response("No disponible", { status: 404 });
  if (!walletwalletReady()) return Response.json({ ok: false, error: "Falta WALLETWALLET_API_KEY (debe empezar con ww_live_)" });
  try {
    return Response.json(await walletwalletSelfTest(publicOrigin(req.nextUrl.origin)));
  } catch (e) {
    return Response.json({ ok: false, error: e instanceof Error ? e.message : String(e) }, { status: 502 });
  }
}
