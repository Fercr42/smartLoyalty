import { DocumentReference, FieldValue, Timestamp } from "firebase-admin/firestore";
import type { MulticastMessage } from "firebase-admin/messaging";
import { adminDb, adminMessaging } from "../firebase/admin";
import {
  notifyWalletHolders,
  notifyWalletMember,
  setWalletPromoLink,
  walletIssuerId,
  type WalletCompany,
} from "./google-wallet";
import { appleWalletEnabled } from "./apple-wallet";
import { appleHolders, refreshApplePasses } from "./apple-wallet-updates";
import { companyLocale } from "../i18n/config";
import { messages } from "../i18n/messages";
import { planState } from "./plan";
import { cleanRewards, type Reward } from "./rewards";

// Envío de notificaciones: ahora, programadas (scheduledJobs) y por grupo de clientes.

export const NOTIFICATION_TYPES = ["promo", "horario", "evento", "aviso"];
export const AUDIENCES = ["all", "frequent", "inactive", "near_reward"] as const;
export type Audience = (typeof AUDIENCES)[number];
export const REPEATS = ["none", "daily", "weekly"] as const;
export type Repeat = (typeof REPEATS)[number];

export const FREQUENT_VISITS = 5;
export const INACTIVE_DAYS = 30;

const DAY = 86_400_000;
export const DEAD_TOKEN = [
  "messaging/registration-token-not-registered",
  "messaging/invalid-registration-token",
];
const IMAGE = /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/;
const MAX_IMAGE = 2_800_000; // caracteres base64 (~2 MB de foto)
const PART_SIZE = 900_000; // un documento de Firestore admite máx. 1 MB: la foto se guarda en partes
const CLAIM_MS = 10 * 60_000;
const MAX_ATTEMPTS = 3;

export class InputError extends Error {}

// Lo que queda guardado para enviar, ahora o después.
export type StoredNotification = {
  type: string;
  title: string;
  body: string;
  audience: Audience;
  ctaLabel: string;
  ctaUrl: string;
  imageId?: string;
  couponId?: string;
  memberIds?: string[]; // solo estos clientes (ej. pedir reseña)
  link?: string; // abrir este enlace en vez de la página de la promo
  kind?: "review" | "near_reward" | "birthday" | "winback"; // envíos automáticos (se muestran distinto en el historial)
};

type MemberData = { stamps?: number; totalVisits?: number; lastStampAt?: Timestamp };

export function parseNotificationInput(raw: Record<string, unknown>) {
  const s = (v: unknown) => (typeof v === "string" ? v.trim() : "");
  const type = s(raw.type);
  const title = s(raw.title);
  const body = s(raw.body);
  const imageData = s(raw.imageData);
  const ctaUrl = s(raw.ctaUrl);
  const ctaLabel = s(raw.ctaLabel);

  if (!NOTIFICATION_TYPES.includes(type)) throw new InputError("Tipo inválido");
  if (!title || title.length > 65) throw new InputError("El título es obligatorio (máx. 65)");
  if (!body || body.length > 240) throw new InputError("El mensaje es obligatorio (máx. 240)");
  if (imageData && (imageData.length > MAX_IMAGE || !IMAGE.test(imageData)))
    throw new InputError("La foto debe ser JPG, PNG o WebP de menos de 2 MB");
  if (ctaUrl && !/^https:\/\/\S+$/.test(ctaUrl)) throw new InputError("El enlace del botón debe empezar con https://");
  if (ctaLabel.length > 30) throw new InputError("El texto del botón es muy largo (máx. 30)");

  const audience = (AUDIENCES as readonly string[]).includes(s(raw.audience)) ? (s(raw.audience) as Audience) : "all";

  let coupon: { title: string; expiresAt: number; expiresDate: string } | undefined;
  if (raw.coupon && typeof raw.coupon === "object") {
    const c = raw.coupon as Record<string, unknown>;
    const couponTitle = s(c.title);
    const expiresAt = Number(c.expiresAt);
    const expiresDate = s(c.expiresDate);
    if (!couponTitle || couponTitle.length > 60) throw new InputError("El cupón necesita un nombre (máx. 60)");
    if (!Number.isFinite(expiresAt) || expiresAt <= Date.now() || expiresAt > Date.now() + 366 * DAY || !/^\d{4}-\d{2}-\d{2}$/.test(expiresDate))
      throw new InputError("La fecha de vencimiento del cupón no es válida");
    coupon = { title: couponTitle, expiresAt, expiresDate };
  }

  let schedule: { sendAt: number; repeat: Repeat } | undefined;
  if (raw.sendAt != null) {
    const sendAt = Number(raw.sendAt);
    if (!Number.isFinite(sendAt) || sendAt < Date.now() - 60_000 || sendAt > Date.now() + 366 * DAY)
      throw new InputError("La fecha de envío no es válida");
    const repeat = (REPEATS as readonly string[]).includes(s(raw.repeat)) ? (s(raw.repeat) as Repeat) : "none";
    schedule = { sendAt, repeat };
  }

  return { type, title, body, imageData, ctaLabel: ctaUrl ? ctaLabel : "", ctaUrl, audience, coupon, schedule };
}

export type NotificationInput = ReturnType<typeof parseNotificationInput>;

// Guarda foto y cupón; devuelve lo necesario para enviar (ahora o en cada repetición).
export async function prepareNotification(
  companyRef: DocumentReference,
  input: NotificationInput
): Promise<StoredNotification> {
  let imageId: string | undefined;
  if (input.imageData) {
    const images = companyRef.collection("promoImages");
    imageId = images.doc().id;
    const batch = companyRef.firestore.batch();
    let parts = 0;
    for (let i = 0; i < input.imageData.length; i += PART_SIZE, parts++) {
      batch.set(images.doc(`${imageId}_${parts}`), { data: input.imageData.slice(i, i + PART_SIZE) });
    }
    batch.set(images.doc(imageId), { parts });
    await batch.commit();
  }

  let couponId: string | undefined;
  if (input.coupon) {
    const ref = companyRef.collection("coupons").doc();
    await ref.set({
      title: input.coupon.title,
      expiresAt: Timestamp.fromMillis(input.coupon.expiresAt),
      expiresDate: input.coupon.expiresDate,
      active: true,
      redemptions: 0,
      createdAt: FieldValue.serverTimestamp(),
    });
    couponId = ref.id;
  }

  return {
    type: input.type,
    title: input.title,
    body: input.body,
    audience: input.audience,
    ctaLabel: input.ctaLabel,
    ctaUrl: input.ctaUrl,
    ...(imageId ? { imageId } : {}),
    ...(couponId ? { couponId } : {}),
  };
}

export function inAudience(audience: Audience, member: MemberData, rewards: Reward[], now = Date.now()) {
  const visits = member.totalVisits ?? 0;
  const stamps = member.stamps ?? 0;
  const lastVisit = member.lastStampAt?.toMillis?.() ?? 0;
  switch (audience) {
    case "all":
      return true;
    case "frequent":
      return visits >= FREQUENT_VISITS;
    case "inactive":
      return visits > 0 && now - lastVisit > INACTIVE_DAYS * DAY;
    case "near_reward":
      return rewards.some((r) => r.stamps - stamps === 1);
  }
}

// Cuántos celulares y clientes hay en cada grupo (para el panel).
export async function audienceCounts(companyRef: DocumentReference) {
  const [company, members, subs] = await Promise.all([
    companyRef.get(),
    companyRef.collection("walletMembers").get(),
    companyRef.collection("subscribers").where("channel", "==", "webpush").get(),
  ]);
  const rewards = cleanRewards(company.data()?.loyalty?.rewards);
  const counts = {} as Record<Audience, { devices: number; members: number }>;
  for (const audience of AUDIENCES) {
    if (audience === "all") {
      counts.all = { devices: subs.size, members: members.size };
      continue;
    }
    const ids = new Set(members.docs.filter((d) => inAudience(audience, d.data(), rewards)).map((d) => d.id));
    counts[audience] = {
      members: ids.size,
      devices: subs.docs.filter((s) => ids.has(s.data().memberId)).length,
    };
  }
  return counts;
}

export async function sendNotification(companyId: string, payload: StoredNotification, origin: string) {
  const db = adminDb();
  const companyRef = db.collection("companies").doc(companyId);
  const company = await companyRef.get();
  if (!company.exists) throw new InputError("Primero registra tu empresa");
  const data = company.data()!;

  const rawLogo: string = data.logoUrl ?? "";
  const logoUrl = rawLogo.startsWith("/") ? `${origin}${rawLogo}` : rawLogo;
  const notificationRef = companyRef.collection("notifications").doc();
  const promoUrl = `${origin}/promo/${companyId}/${notificationRef.id}`;
  // ?src= permite saber desde dónde se abrió la promo (estadísticas).
  const link = payload.link || `${promoUrl}?src=push`;
  const imageUrl = payload.imageId ? `${promoUrl}/image` : "";

  // Guardar antes de enviar: la página de la promo debe existir cuando el cliente toque la notificación.
  await notificationRef.set({
    type: payload.type,
    title: payload.title,
    body: payload.body,
    hasImage: Boolean(payload.imageId),
    ...(payload.imageId ? { imageId: payload.imageId } : {}),
    ...(payload.couponId ? { couponId: payload.couponId } : {}),
    ctaLabel: payload.ctaLabel ?? "",
    ctaUrl: payload.ctaUrl ?? "",
    audience: payload.memberIds ? "members" : payload.audience,
    ...(payload.kind ? { kind: payload.kind } : {}),
    sent: 0,
    failed: 0,
    views: 0,
    createdAt: FieldValue.serverTimestamp(),
  });

  // null = todos
  let memberIds: Set<string> | null = null;
  if (payload.memberIds) {
    memberIds = new Set(payload.memberIds);
  } else if (payload.audience !== "all") {
    const members = await companyRef.collection("walletMembers").get();
    const rewards = cleanRewards(data.loyalty?.rewards);
    memberIds = new Set(members.docs.filter((d) => inAudience(payload.audience, d.data(), rewards)).map((d) => d.id));
  }

  const subs = await companyRef.collection("subscribers").where("channel", "==", "webpush").get();
  const targetSubs = subs.docs.filter((d) => !memberIds || memberIds.has(d.data().memberId));
  const tokens = targetSubs.map((d) => d.id);
  // Clientes a los que les llegó (para medir si volvieron después de la campaña).
  const reached = new Set<string>(targetSubs.map((d) => d.data().memberId).filter(Boolean));

  let sent = 0;
  let failed = 0;
  const dead: string[] = [];
  const memberOfToken = new Map(targetSubs.map((d) => [d.id, d.data().memberId as string | undefined]));
  const delivered = new Set<string>(); // clientes con al menos una notificación aceptada por el celular
  for (let i = 0; i < tokens.length; i += 500) {
    const chunk = tokens.slice(i, i + 500);
    const message: MulticastMessage = {
      tokens: chunk,
      notification: { title: payload.title, body: payload.body },
      data: { type: payload.type, link },
      webpush: {
        notification: {
          ...(logoUrl ? { icon: logoUrl } : {}),
          // La foto grande solo se ve en Android y computadora; iPhone la ignora.
          ...(imageUrl ? { image: imageUrl } : {}),
        },
        // FCM exige HTTPS en el link (en localhost se omite).
        ...(link.startsWith("https://") ? { fcmOptions: { link } } : {}),
      },
    };
    const res = await adminMessaging().sendEachForMulticast(message);
    sent += res.successCount;
    failed += res.failureCount;
    res.responses.forEach((r, j) => {
      if (r.error && DEAD_TOKEN.includes(r.error.code)) dead.push(chunk[j]);
      const member = memberOfToken.get(chunk[j]);
      if (r.success && member) delivered.add(member);
    });
  }

  for (let i = 0; i < dead.length; i += 500) {
    const batch = db.batch();
    dead.slice(i, i + 500).forEach((t) => batch.delete(companyRef.collection("subscribers").doc(t)));
    await batch.commit();
  }

  let wallet = "off";
  const walletBody =
    payload.kind === "review"
      ? `${payload.body} ${messages[companyLocale(data as { language?: unknown })].pass.reviewWalletHint}`.slice(0, 500)
      : payload.body;
  if (walletIssuerId()) {
    try {
      if (!memberIds) {
        wallet = await notifyWalletHolders(companyId, payload.title, payload.body);
      } else {
        let delivered = 0;
        const ids = [...memberIds];
        for (let i = 0; i < ids.length; i += 10) {
          const batch = ids.slice(i, i + 10);
          const results = await Promise.all(
            batch.map((id) => notifyWalletMember(companyId, id, payload.title, walletBody))
          );
          results.forEach((ok, j) => ok && reached.add(batch[j]));
          delivered += results.filter(Boolean).length;
        }
        wallet = delivered ? "ok" : "sin-tarjetas";
      }
      if (wallet === "ok") {
        await setWalletPromoLink(
          { ...data, id: companyId } as WalletCompany,
          origin,
          { title: payload.title, url: payload.link || `${promoUrl}?src=wallet` },
          memberIds ? [...memberIds] : null
        );
      }
    } catch (e) {
      console.error(e);
      wallet = "error";
    }
  }

  if (wallet === "ok" && !memberIds) {
    // Mensaje a toda la clase de Wallet: le llega a quienes guardaron su tarjeta.
    const walletMembers = await companyRef.collection("walletMembers").where("platform", "==", "google").select().get();
    walletMembers.docs.forEach((d) => reached.add(d.id));
  }

  // Apple Wallet no tiene mensajes como Google: la promo va al reverso del pase y, al cambiar,
  // el iPhone la muestra como notificación. Se avisa a los iPhones para que descarguen el pase.
  let apple = 0;
  if (appleWalletEnabled()) {
    try {
      const appleBody =
        payload.kind === "review"
          ? `${messages[companyLocale(data as { language?: unknown })].pass.reviewAppleHint} ${payload.body}`
          : payload.body;
      const promo = { title: payload.title.slice(0, 80), body: appleBody.slice(0, 400), at: Date.now(), ...(payload.kind === "review" ? { review: true } : { url: payload.link || `${promoUrl}?src=wallet` }) }; // la reseña ya tiene su propio enlace en la tarjeta
      const holders = new Set(await appleHolders(companyId));
      if (!memberIds) {
        await companyRef.update({ appleWalletPromo: promo });
        apple = await refreshApplePasses(companyId, null);
        holders.forEach((id) => reached.add(id));
      } else {
        const ids = [...memberIds];
        for (let i = 0; i < ids.length; i += 500) {
          const batch = db.batch();
          ids.slice(i, i + 500).forEach((id) =>
            batch.set(companyRef.collection("walletMembers").doc(id), { applePromo: promo }, { merge: true })
          );
          await batch.commit();
        }
        apple = await refreshApplePasses(companyId, ids);
        ids.filter((id) => holders.has(id)).forEach((id) => reached.add(id));
      }
    } catch (e) {
      console.error("Apple Wallet promo", e);
    }
  }

  // Encuesta de reseña que no le llegó a nadie: no cuenta como pedida, se puede volver a programar.
  if (payload.kind === "review" && memberIds) {
    // Llegó si algún celular la aceptó o si quedó en su tarjeta de Wallet.
    const walletReached = new Set([...reached].filter((id) => !targetSubs.some((d) => d.data().memberId === id)));
    const missed = [...memberIds].filter((id) => !delivered.has(id) && !walletReached.has(id));
    for (const id of missed) {
      await companyRef
        .collection("walletMembers")
        .doc(id)
        .update({ reviewRequestedAt: FieldValue.delete(), reviewRequests: FieldValue.increment(-1) })
        .catch(() => {});
    }
  }

  await notificationRef.update({
    sent,
    failed,
    wallet,
    appleWallet: apple,
    recipients: [...reached].slice(0, 20_000),
    recipientCount: reached.size,
  });
  return { sent, failed, removed: dead.length, promoUrl, wallet, notificationId: notificationRef.id };
}

type ScheduledJob = {
  companyId: string;
  payload: StoredNotification;
  sendAt: Timestamp;
  repeat: Repeat;
  attempts?: number;
};

export async function scheduleNotification(
  companyId: string,
  payload: StoredNotification,
  sendAt: number,
  repeat: Repeat
) {
  const ref = adminDb().collection("scheduledJobs").doc();
  await ref.set({
    companyId,
    payload,
    sendAt: Timestamp.fromMillis(sendAt),
    repeat,
    attempts: 0,
    createdAt: FieldValue.serverTimestamp(),
  });
  return ref.id;
}

// Envía lo que ya tocaba. Cada trabajo se "reclama" moviendo su hora 10 min adelante,
// así dos ejecuciones no lo mandan dos veces; si el envío falla, se reintenta sola (máx. 3).
export async function runDueJobs(origin: string, max = 20) {
  const db = adminDb();
  const now = Date.now();
  const due = await db.collection("scheduledJobs").where("sendAt", "<=", Timestamp.fromMillis(now)).limit(max).get();
  const results: { id: string; sent?: number; error?: boolean; skipped?: string }[] = [];

  for (const doc of due.docs) {
    const job = await db.runTransaction(async (tx) => {
      const snap = await tx.get(doc.ref);
      if (!snap.exists || (snap.data()?.sendAt?.toMillis?.() ?? Infinity) > now) return null;
      tx.update(doc.ref, { sendAt: Timestamp.fromMillis(now + CLAIM_MS), attempts: FieldValue.increment(1) });
      return snap.data() as ScheduledJob;
    });
    if (!job) continue;
    if ((job.attempts ?? 0) >= MAX_ATTEMPTS) {
      await doc.ref.delete();
      continue;
    }
    try {
      const company = await db.collection("companies").doc(job.companyId).get();
      if (!planState(company.data()?.plan).allowed) {
        await doc.ref.delete(); // prueba vencida: no se envía
        results.push({ id: doc.id, skipped: "plan" });
        continue;
      }
      const result = await sendNotification(job.companyId, job.payload, origin);
      if (job.repeat === "daily" || job.repeat === "weekly") {
        const step = job.repeat === "daily" ? DAY : 7 * DAY;
        let next = job.sendAt.toMillis() + step;
        while (next <= now) next += step;
        await doc.ref.update({ sendAt: Timestamp.fromMillis(next), attempts: 0, lastSentAt: FieldValue.serverTimestamp() });
      } else {
        await doc.ref.delete();
      }
      results.push({ id: doc.id, sent: result.sent });
    } catch (e) {
      console.error("Trabajo programado", doc.id, e);
      results.push({ id: doc.id, error: true });
    }
  }
  return results;
}
