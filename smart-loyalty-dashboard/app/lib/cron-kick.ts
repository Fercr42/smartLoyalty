import { after } from "next/server";
import { adminDb } from "../firebase/admin";
import { runAutomations } from "./automations";
import { moveOwnerContacts } from "./owner-contact";
import { runDueJobs } from "./send-notification";
import { cleanupSubscribers } from "./subscriber-cleanup";

// Todo lo que corre "solo": envíos programados, automatizaciones y limpieza de suscriptores.
export async function runCron(origin: string) {
  const results = await runDueJobs(origin);
  await moveOwnerContacts().catch((e) => console.error("Contactos de dueños", e));
  const automations = await runAutomations(origin);
  const cleanup = await cleanupSubscribers().catch((e) => {
    console.error("Limpieza de suscriptores", e);
    return { error: true };
  });
  await adminDb().collection("system").doc("cron").set({ lastRun: Date.now() }, { merge: true });
  return { processed: results.length, results, automations, cleanup };
}

const KICK_EVERY_MS = 2 * 60_000;

// Respaldo por si el cron externo se atrasa (GitHub puede tardar horas): cuando alguien usa el sitio,
// revisar lo pendiente como máximo cada 2 minutos, después de responder para no hacer esperar a nadie.
export function kickCron(origin: string) {
  after(async () => {
    try {
      const db = adminDb();
      const ref = db.collection("system").doc("cron");
      const claimed = await db.runTransaction(async (tx) => {
        const snap = await tx.get(ref);
        const last = Math.max(snap.data()?.lastRun ?? 0, snap.data()?.lastKick ?? 0);
        if (Date.now() - last < KICK_EVERY_MS) return false;
        tx.set(ref, { lastKick: Date.now() }, { merge: true });
        return true;
      });
      if (claimed) await runCron(origin);
    } catch (e) {
      console.error("Cron de respaldo", e);
    }
  });
}

// Envíos que tocan en pocos minutos (la reseña después de la compra): la misma función espera y los manda a tiempo,
// sin depender del cron externo. La ruta que lo usa necesita maxDuration = 300. Si falla, el envío sigue
// programado y sale con el cron. Dos ejecuciones a la vez no lo mandan doble (runDueJobs aparta cada envío).
const MAX_WAIT_MS = 4 * 60_000;
export function sendWhenDue(origin: string, sendAt: number) {
  const wait = sendAt - Date.now() + 2_000;
  if (wait > MAX_WAIT_MS) return;
  after(async () => {
    await new Promise((resolve) => setTimeout(resolve, Math.max(wait, 0)));
    await runDueJobs(origin).catch((e) => console.error("Envío a tiempo", e));
  });
}
