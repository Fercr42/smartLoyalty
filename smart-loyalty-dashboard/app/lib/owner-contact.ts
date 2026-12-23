import { FieldValue, type DocumentReference, type DocumentSnapshot } from "firebase-admin/firestore";
import { adminDb } from "../firebase/admin";

// Contacto del dueño (correo, nombre y WhatsApp). La ficha companies/{id} es pública porque la página del QR
// la necesita, así que estos datos van aparte, en companies/{id}/private/contact: solo los lee el servidor.
export type OwnerContact = { email: string; ownerName: string; phone: string };

export const contactRef = (companyRef: DocumentReference) => companyRef.collection("private").doc("contact");

const text = (v: unknown) => (typeof v === "string" ? v : "");
const isLegacy = (data?: Record<string, unknown>) => Boolean(data && ("owner" in data || "ownerName" in data || "phone" in data));

// Contacto de cada negocio. A los registrados antes, que lo tenían en la ficha pública, se les mueve.
export async function ownerContacts(companies: DocumentSnapshot[]): Promise<Map<string, OwnerContact>> {
  const result = new Map<string, OwnerContact>();
  if (!companies.length) return result;
  const contacts = await adminDb().getAll(...companies.map((c) => contactRef(c.ref)));
  for (const [i, company] of companies.entries()) {
    const old = company.data();
    const saved = contacts[i].data();
    const contact = {
      email: text(saved?.email) || text(old?.owner),
      ownerName: text(saved?.ownerName) || text(old?.ownerName),
      phone: text(saved?.phone) || text(old?.phone),
    };
    result.set(company.id, contact);
    if (isLegacy(old)) {
      const batch = adminDb().batch();
      batch.set(contactRef(company.ref), contact, { merge: true });
      batch.update(company.ref, { owner: FieldValue.delete(), ownerName: FieldValue.delete(), phone: FieldValue.delete() });
      await batch.commit();
    }
  }
  return result;
}

// Una sola vez: mueve el contacto de todos los negocios que ya existían (lo llama el cron).
export async function moveOwnerContacts() {
  const flag = adminDb().collection("system").doc("ownerContacts");
  if ((await flag.get()).data()?.done) return;
  const companies = await adminDb().collection("companies").get();
  for (let i = 0; i < companies.docs.length; i += 100) await ownerContacts(companies.docs.slice(i, i + 100));
  await flag.set({ done: true, at: FieldValue.serverTimestamp(), total: companies.size });
}
