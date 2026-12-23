import { adminDb } from "../firebase/admin";
import { companyLocale } from "../i18n/config";
import { messages } from "../i18n/messages";
import { logoTextFor, passColors, passJson, reviewPending, type AppleCompany, type AppleMember, type PassImages } from "./apple-wallet";
import { renderPassImages } from "./apple-pass-images";
import { passcreatorStrip } from "./passcreator";
import { validLocation } from "./location";
import { stampProgress } from "./stamp-dots";
import { walletwalletKey } from "./walletwallet-config";

// Apple Wallet a través de WalletWallet (walletwallet.dev), mientras no tengamos certificado propio de Apple.
// WalletWallet firma el pase con su cuenta de Apple y avisa al iPhone cuando lo cambiamos.
//  1) La primera vez que el cliente toca "Agregar a Apple Wallet" se crea su pase y le mandamos el .pkpass.
//  2) Si ya lo tenía, se actualiza y se abre la página de WalletWallet para volver a agregarlo.
//  3) Cuando cambian puntos, promo o diseño, se reemplaza el pase (PUT) y WalletWallet avisa al iPhone.
// Variable: WALLETWALLET_API_KEY (secreta, empieza con ww_live_).
// Imágenes y color propio son del plan Pro: si la cuenta no lo tiene, se manda el pase sin ellos.

const API = "https://api.walletwallet.dev";
const DUMMY_CONFIG = { passTypeId: "pass.walletwallet", teamId: "WALLETWALLET" };

export class WalletWalletError extends Error {
  constructor(
    message: string,
    readonly status: number
  ) {
    super(message);
  }
}

async function call<T = Record<string, unknown>>(path: string, method: string, body?: unknown): Promise<T> {
  const res = await fetch(`${API}${path}`, {
    method,
    headers: { Authorization: `Bearer ${walletwalletKey()}`, "Content-Type": "application/json", Accept: "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
    signal: AbortSignal.timeout(25_000),
  });
  const text = await res.text();
  if (!res.ok) {
    // Los errores pueden repetir la imagen en base64: se recorta para que el motivo quede visible.
    const reason = text.replace(/(data:image\/[a-z]+;base64,)?[A-Za-z0-9+/=]{120,}/g, "[imagen]").slice(0, 500);
    throw new WalletWalletError(`WalletWallet ${method} ${path} ${res.status}: ${reason}`, res.status);
  }
  try {
    return (text ? JSON.parse(text) : {}) as T;
  } catch {
    return {} as T;
  }
}

// Colores fijos del plan gratis: el más parecido al del negocio (si no hay Pro, por lo menos se acerca).
const PRESETS = { blue: "#1e40af", green: "#15803d", red: "#b91c1c", purple: "#7e22ce", orange: "#c2410c", dark: "#111827" } as const;
export function nearestPreset(hex: string): keyof typeof PRESETS {
  const rgb = (h: string) => {
    const n = parseInt(h.replace("#", "").padEnd(6, "0").slice(0, 6), 16);
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  };
  const [r, g, b] = rgb(hex);
  let best: keyof typeof PRESETS = "dark";
  let bestDistance = Infinity;
  for (const [name, value] of Object.entries(PRESETS) as [keyof typeof PRESETS, string][]) {
    const [pr, pg, pb] = rgb(value);
    const d = 2 * (r - pr) ** 2 + 4 * (g - pg) ** 2 + 3 * (b - pb) ** 2;
    if (d < bestDistance) [best, bestDistance] = [name, d];
  }
  return best;
}

type JsonField = { key: string; label?: string; value?: string; changeMessage?: string };
type WWField = { label?: string; value: string; changeMessage?: string };

const clip = (s: string | undefined, max: number) => [...(s ?? "")].slice(0, max).join("");
const field = (f: JsonField): WWField => ({
  ...(f.label ? { label: clip(f.label, 64) } : {}),
  value: clip(String(f.value ?? ""), 256) || "-",
  ...(f.changeMessage ? { changeMessage: clip(f.changeMessage, 128) } : {}),
});

const BLANK = "\u00a0";

export type WWImages = { icon?: string; logo?: string; strip?: string };

// Cuerpo del pase en el formato de WalletWallet. Función pura (sin red) para poder probarla.
// Sale del mismo pass.json del pase propio: mismos textos, mismos avisos al cambiar.
export function walletwalletBody(
  company: AppleCompany,
  memberId: string,
  member: AppleMember,
  origin: string,
  { images, pro = true }: { images?: WWImages; pro?: boolean } = {}
) {
  const json = passJson({ company, memberId, member, origin, config: DUMMY_CONFIG, authToken: "-" });
  const store = json.storeCard;
  const header = store.headerFields as JsonField[];
  const secondary = [...(store.secondaryFields as JsonField[]), ...(store.auxiliaryFields as JsonField[])];
  const back = store.backFields as JsonField[];
  const code = back.find((f) => f.key === "code");
  const colors = passColors(company);
  const location = validLocation(company.location);
  const withImages = pro && images ? images : {};
  // Con franja, el saldo va arriba a la derecha (como en el pase propio); sin franja, en grande.
  const balanceOnTop = Boolean(withImages.strip);
  const name = json.organizationName;
  // WalletWallet exige logoText o un campo principal. Si el nombre no cabe junto al saldo, va el logo solo.
  const primary = balanceOnTop ? [] : header.map(field);
  // Con logo se manda un espacio duro: WalletWallet rechaza el pase sin texto, y así no se ve nada de más.
  const logoText =
    json.logoText ?? (primary.length ? undefined : withImages.logo ? BLANK : (logoTextFor(name, false) ?? clip(name, 24)));
  // Tocar el aviso siempre abre la tarjeta (regla de Apple). Si fue por una reseña, el botón lleva a calificar.
  const offers =
    (reviewPending(company, member) ? back.find((f) => f.key === "review")?.value : undefined) ??
    back.find((f) => f.key === "promo_link")?.value ?? back.find((f) => f.key === "promos")?.value;
  // Hasta 10 campos atrás; el código de la tarjeta siempre queda.
  const backFields = [...back.filter((f) => f !== code).slice(0, code ? 9 : 10), ...(code ? [code] : [])];

  return {
    organizationName: clip(name, 64),
    description: clip(json.description, 128),
    ...(logoText ? { logoText: clip(logoText, 64) } : {}),
    barcodeValue: memberId,
    barcodeFormat: "QR",
    barcodeAltText: code?.value ?? memberId.slice(0, 8).toUpperCase(),
    headerFields: balanceOnTop ? header.map(field) : [],
    primaryFields: primary,
    secondaryFields: secondary.slice(0, 10).map(field),
    backFields: backFields.map(field),
    colorPreset: nearestPreset(colors.background),
    ...(pro ? { color: colors.background } : {}),
    ...(withImages.icon ? { iconURL: withImages.icon } : {}),
    ...(withImages.logo ? { logoURL: withImages.logo } : {}),
    ...(withImages.strip ? { stripURL: withImages.strip } : {}),
    // Botón debajo de la tarjeta (iOS 27 en adelante): abre la última promoción o, si no hay, la página del negocio.
    // Apple no deja que la notificación abra otra cosa que la tarjeta: este es el camino más corto.
    ...(pro && offers ? { featuredActions: [{ identifier: "offers", type: "viewOffersRewards", url: offers }] } : {}),
    ...(location ? { locations: [{ latitude: location.lat, longitude: location.lng, relevantText: clip(name, 128) }] } : {}),
    sharingProhibited: true,
  };
}

// Imágenes en PNG como data URI (las mismas del pase propio). Así WalletWallet no tiene que descargar
// nuestras URLs (la versión de prueba está protegida) y los formatos WebP no dan problema.
// Con sellos, la franja es distinta para cada cliente: lleva los suyos dibujados.
export async function walletwalletImages(company: AppleCompany, origin: string, stamps: number): Promise<WWImages> {
  const dots = stampProgress(company.loyalty, stamps);
  const png: PassImages = await renderPassImages(company, origin, stamps, dots ? undefined : passcreatorStrip(company, origin));
  const uri = (buf?: Buffer) => (buf?.length && buf.length < 900_000 ? `data:image/png;base64,${buf.toString("base64")}` : undefined);
  return {
    icon: uri(png["icon@3x.png"] ?? png["icon@2x.png"] ?? png["icon.png"]),
    logo: uri(png["logo@3x.png"] ?? png["logo@2x.png"] ?? png["logo.png"]),
    strip: uri(png["strip@2x.png"] ?? png["strip.png"]),
  };
}

// Si la cuenta no tiene Pro (pasó la prueba), WalletWallet responde 403 a las imágenes y al color:
// se recuerda un rato para no fallar dos veces en cada pase.
let proDeniedUntil = 0;
async function send<T>(path: string, method: string, build: (pro: boolean) => object): Promise<T> {
  const pro = Date.now() > proDeniedUntil;
  try {
    return await call<T>(path, method, build(pro));
  } catch (e) {
    if (!(pro && e instanceof WalletWalletError && e.status === 403)) throw e;
    console.warn("WalletWallet sin Pro: pase sin imágenes ni color propio", e.message);
    proDeniedUntil = Date.now() + 30 * 60_000;
    return call<T>(path, method, build(false));
  }
}

type MemberWW = { serial?: string; shareUrl?: string };
type Created = { serialNumber?: string; applePass?: string; shareUrl?: string };
type Updated = { unchanged?: boolean; notifiedDevices?: number };

// Lee negocio y cliente (las tarjetas unidas a otra muestran los datos de la principal).
async function load(companyId: string, memberId: string) {
  const companyRef = adminDb().collection("companies").doc(companyId);
  const memberRef = companyRef.collection("walletMembers").doc(memberId);
  const [company, member] = await Promise.all([companyRef.get(), memberRef.get()]);
  if (!company.exists || !member.exists) return null;
  let data = (member.data() ?? {}) as AppleMember & { mergedInto?: string; walletwallet?: MemberWW };
  const own = data.walletwallet;
  if (data.mergedInto) {
    const main = await companyRef.collection("walletMembers").doc(data.mergedInto).get();
    if (main.exists) data = { ...(main.data() as AppleMember), applePromo: data.applePromo ?? main.data()?.applePromo };
  }
  return { company: { ...company.data(), id: companyId } as AppleCompany, memberRef, data, own };
}

const update = (serial: string, build: (pro: boolean) => object) =>
  send<Updated>(`/api/passes/${encodeURIComponent(serial)}`, "PUT", build);

// Lo que recibe Safari al tocar "Agregar a Apple Wallet":
//  - pase nuevo: el .pkpass para agregarlo directo;
//  - pase que ya existía: se pone al día y se abre la página de WalletWallet (siempre da la versión actual).
export async function walletwalletDownload(companyId: string, memberId: string, origin: string) {
  const loaded = await load(companyId, memberId);
  if (!loaded) return null;
  const { company, memberRef, data, own } = loaded;
  const images = await walletwalletImages(company, origin, data.stamps ?? 0);
  const build = (pro: boolean) => walletwalletBody(company, memberId, data, origin, { images, pro });

  const shareUrl = own?.shareUrl ?? "";
  if (own?.serial && shareUrl) {
    try {
      await update(own.serial, build);
      return { redirect: shareUrl } as const;
    } catch (e) {
      // 404/410: el pase se anuló o perdió su certificado; se crea uno nuevo.
      if (!(e instanceof WalletWalletError && (e.status === 404 || e.status === 410))) throw e;
    }
  }

  const created = await send<Created>("/api/passes", "POST", build);
  const serial = created.serialNumber ?? "";
  if (!serial) throw new Error(`WalletWallet: respuesta sin pase (${JSON.stringify(created).slice(0, 200)})`);
  const page = created.shareUrl ?? `https://pass.walletwallet.dev/p/${serial}`;
  await memberRef.set({ walletwallet: { serial, shareUrl: page }, appleWallet: true }, { merge: true });
  if (created.applePass) return { pkpass: Buffer.from(created.applePass, "base64") } as const;
  return { redirect: page } as const;
}

// Pone al día los pases de esos clientes (null = todos los del negocio). Devuelve cuántos cambió.
export async function refreshWalletwalletPasses(companyId: string, memberIds: string[] | null, origin: string) {
  const db = adminDb();
  const companyRef = db.collection("companies").doc(companyId);
  let docs;
  if (memberIds) {
    if (!memberIds.length) return 0;
    const ids = new Set(memberIds);
    // También las tarjetas unidas a estas.
    for (let i = 0; i < memberIds.length; i += 30) {
      const merged = await companyRef.collection("walletMembers").where("mergedInto", "in", memberIds.slice(i, i + 30)).select().get();
      merged.docs.forEach((d) => ids.add(d.id));
    }
    const refs = [...ids].map((id) => companyRef.collection("walletMembers").doc(id));
    docs = (await db.getAll(...refs)).filter((d) => d.exists && d.data()?.walletwallet?.serial);
  } else {
    docs = (await companyRef.collection("walletMembers").where("walletwallet.serial", ">", "").get()).docs;
  }
  if (!docs.length) return 0;

  const company = await companyRef.get();
  if (!company.exists) return 0;
  // Las imágenes se repiten entre clientes con los mismos sellos: se dibujan una vez por cantidad.
  const companyData = { ...company.data(), id: companyId } as AppleCompany;
  const drawn = new Map<string, Promise<WWImages>>();
  const imagesFor = (stamps: number) => {
    const key = JSON.stringify(stampProgress(companyData.loyalty, stamps));
    if (!drawn.has(key)) drawn.set(key, walletwalletImages(companyData, origin, stamps));
    return drawn.get(key)!;
  };

  let changed = 0;
  let notified = 0;
  let failed = 0;
  for (let i = 0; i < docs.length; i += 6) {
    await Promise.all(
      docs.slice(i, i + 6).map(async (doc) => {
        const loaded = await load(companyId, doc.id);
        const serial = loaded?.own?.serial;
        if (!loaded || !serial) return;
        try {
          const images = await imagesFor(loaded.data.stamps ?? 0);
          const res = await update(serial, (pro) => walletwalletBody(loaded.company, doc.id, loaded.data, origin, { images, pro }));
          if (!res.unchanged) changed++;
          notified += res.notifiedDevices ?? 0;
        } catch (e) {
          failed++;
          console.error("WalletWallet actualizar", doc.id, e);
        }
      })
    );
  }
  console.info("WalletWallet pases actualizados", companyId, `${changed} cambiados, ${notified} iPhones avisados, ${failed} con error, ${docs.length} en total`);
  return changed;
}

// Clientes con pase de Apple Wallet hecho por WalletWallet.
export async function walletwalletHolders(companyId: string) {
  const snap = await adminDb().collection("companies").doc(companyId).collection("walletMembers").where("walletwallet.serial", ">", "").select().get();
  return snap.docs.map((d) => d.id);
}

export async function walletwalletSaved(companyId: string, memberId: string) {
  const doc = await adminDb().collection("companies").doc(companyId).collection("walletMembers").doc(memberId).get();
  return Boolean(doc.data()?.walletwallet?.serial);
}

// Prueba de punta a punta (solo en la versión de prueba): revisa la cuenta, crea un pase de ejemplo
// y lo actualiza. No toca datos de negocios reales. Gasta 2 operaciones del mes.
export async function walletwalletSelfTest(origin: string) {
  const steps: Record<string, unknown> = {};
  steps.usage = await call("/api/auth/usage", "GET");
  const company: AppleCompany = {
    id: "PRUEBAwalletwallet",
    name: "Rancho Café Luna de la Montaña", // largo, con logo y portada: el caso más exigente
    logoUrl: "https://smartloyalty.app/brand/mark.png",
    brandColor: "#2a1c15",
    description: "Pase de prueba de Smart Loyalty",
    loyalty: { mode: "stamps", rewards: [{ id: "r1", title: "Café gratis", stamps: 10 }] },
    appleWalletPromo: { title: "2x1 de prueba", body: "Solo hoy", at: 1, url: "https://smartloyalty.app/demo" },
    walletCard: { header: "Cliente frecuente", heroUrl: "https://smartloyalty.app/brand/mark.png" },
  };
  const memberId = "3f9a12bc-1111-4222-8333-444455556666";
  const images = await walletwalletImages(company, origin, 5);
  steps.images = Object.fromEntries(Object.entries(images).map(([k, v]) => [k, v ? `${Math.round(v.length / 1024)} KB` : "no"]));
  const created = await send<Created>("/api/passes", "POST", (pro) =>
    walletwalletBody(company, memberId, { stamps: 4, name: "Ana" }, origin, { images, pro })
  );
  steps.serial = created.serialNumber;
  steps.shareUrl = created.shareUrl;
  steps.pkpassKB = created.applePass ? Math.round((created.applePass.length * 3) / 4 / 1024) : 0;
  steps.pro = Date.now() > proDeniedUntil;
  if (created.serialNumber) {
    const updated = await update(created.serialNumber, (pro) =>
      walletwalletBody(company, memberId, { stamps: 5, name: "Ana" }, origin, { images, pro })
    );
    steps.update = updated;
  }
  const m = messages[companyLocale(company)].pass;
  steps.note = `Abre shareUrl en el iPhone: debe decir ${m.unit.stamps} 5`;
  return { ok: Boolean(created.serialNumber), steps };
}
