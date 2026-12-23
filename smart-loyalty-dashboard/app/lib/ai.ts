import Anthropic from "@anthropic-ai/sdk";
import { betaZodOutputFormat } from "@anthropic-ai/sdk/helpers/beta/zod";
import { ApiError as GeminiApiError, GoogleGenAI, ThinkingLevel } from "@google/genai";
import type { DocumentReference } from "firebase-admin/firestore";
import type { NextRequest } from "next/server";
import { z } from "zod";
import { adminAuth, adminDb } from "../firebase/admin";
import { AI_DAILY_LIMIT } from "./ai-context";
import { raceModels } from "./ai-race";
import { PLAN_EXPIRED_MESSAGE, planState, UPGRADE_MESSAGE } from "./plan";

// Llamadas a la IA desde el servidor (las claves nunca llegan al navegador).
// AI_PROVIDER=gemini (por defecto, plan gratis de Google) o AI_PROVIDER=claude.

const PROVIDER = process.env.AI_PROVIDER === "claude" ? "claude" : "gemini";
const CLAUDE_MODEL = "claude-opus-5";
// Se intentan en este orden (ver raceModels). Los "lite" son modelos aparte: suelen responder cuando el principal
// está saturado. GEMINI_MODEL en Vercel pone otro de primero.
const GEMINI_MODELS = [
  ...new Set([process.env.GEMINI_MODEL?.trim() || "gemini-3.6-flash", "gemini-3.5-flash-lite", "gemini-3.1-flash-lite", "gemini-3.8-flash"]),
];

export class AiError extends Error {
  constructor(message: string, public status = 502) {
    super(message);
  }
}

const fail = (error: string, status: number) => Response.json({ error }, { status });

const hasKey = () => Boolean(PROVIDER === "claude" ? process.env.ANTHROPIC_API_KEY : process.env.GEMINI_API_KEY);

// Dueño con sesión, empresa registrada y plan vigente. Devuelve la empresa o la respuesta de error.
export async function aiOwner(req: NextRequest) {
  const idToken = req.headers.get("authorization")?.replace("Bearer ", "");
  if (!idToken) return fail("No autorizado", 401);
  let uid: string;
  try {
    uid = (await adminAuth().verifyIdToken(idToken)).uid;
  } catch {
    return fail("Sesión inválida", 401);
  }
  const companyRef = adminDb().collection("companies").doc(uid);
  const company = await companyRef.get();
  if (!company.exists) return fail("Primero registra tu empresa", 400);
  const plan = planState(company.data()?.plan);
  if (!plan.allowed) return fail(PLAN_EXPIRED_MESSAGE, 402);
  if (!plan.features.ai) return fail(UPGRADE_MESSAGE, 402);
  if (!hasKey()) return fail("La IA todavía no está configurada.", 503);
  return { uid, companyRef, company: company.data()! };
}

// Máximo de usos por día por restaurante (cuida el costo y los límites del plan gratis).
export async function takeAiCredit(companyRef: DocumentReference) {
  const ref = companyRef.collection("private").doc("aiUsage");
  const day = new Date().toISOString().slice(0, 10);
  return companyRef.firestore.runTransaction(async (tx) => {
    const data = (await tx.get(ref)).data();
    const count = data?.day === day ? Number(data.count) || 0 : 0;
    if (count >= AI_DAILY_LIMIT) return false;
    tx.set(ref, { day, count: count + 1 });
    return true;
  });
}

// Si la IA no respondió, ese uso no cuenta.
export async function returnAiCredit(companyRef: DocumentReference) {
  const ref = companyRef.collection("private").doc("aiUsage");
  await companyRef.firestore
    .runTransaction(async (tx) => {
      const data = (await tx.get(ref)).data();
      if (data?.day === new Date().toISOString().slice(0, 10) && Number(data.count) > 0) tx.update(ref, { count: Number(data.count) - 1 });
    })
    .catch((e) => console.error("IA: devolver uso", e));
}

const BUSY = "La IA está ocupada. Inténtalo en un minuto.";
const RETRY = "La IA no respondió. Inténtalo de nuevo.";

// Vercel corta a los 60 s. Si un modelo no contesta en 7 s, entra el siguiente en paralelo.
const GEMINI_TOTAL_MS = 50_000;
const GEMINI_STAGGER_MS = 7_000;

async function askGemini<T extends z.ZodType>(schema: T, system: string, content: string): Promise<z.infer<T>> {
  const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });
  const started = Date.now();

  const run = async (model: string, signal: AbortSignal): Promise<z.infer<T>> => {
    const ask = (lowThinking: boolean) =>
      ai.models.generateContent({
        model,
        contents: content,
        config: {
          systemInstruction: system,
          responseMimeType: "application/json",
          responseJsonSchema: z.toJSONSchema(schema),
          // Poco razonamiento: responde más rápido y para textos cortos alcanza.
          ...(lowThinking ? { thinkingConfig: { thinkingLevel: ThinkingLevel.LOW } } : {}),
          abortSignal: signal,
          httpOptions: { timeout: Math.max(GEMINI_TOTAL_MS - (Date.now() - started), 10_000) },
        },
      });
    try {
      const response = await ask(true).catch((e) => {
        // Un modelo que no acepta el nivel de razonamiento: se reintenta sin él.
        if (e instanceof GeminiApiError && e.status === 400 && /thinking/i.test(e.message)) return ask(false);
        throw e;
      });
      const parsed = schema.safeParse(JSON.parse(response.text ?? "null"));
      if (!parsed.success) throw new AiError("La IA no pudo responder esta vez. Prueba escribirlo de otra forma.");
      console.log("Gemini", model, `${Date.now() - started} ms`);
      return parsed.data;
    } catch (e) {
      if (!signal.aborted) {
        const status = e instanceof GeminiApiError ? e.status : "";
        console.warn("Gemini falló", model, status, e instanceof Error ? e.message.slice(0, 300) : e);
      }
      throw e;
    }
  };

  try {
    return await raceModels(GEMINI_MODELS, run, { staggerMs: GEMINI_STAGGER_MS, totalMs: GEMINI_TOTAL_MS });
  } catch (e) {
    console.error("Gemini: ningún modelo respondió", `${Date.now() - started} ms`);
    if (e instanceof AiError) throw e;
    if (e instanceof Error && (e.name === "TimeoutError" || e.name === "AbortError")) throw new AiError(BUSY, 429);
    if (e instanceof GeminiApiError && (e.status === 429 || e.status >= 500)) throw new AiError(BUSY, 429);
    throw new AiError(RETRY);
  }
}

async function askClaude<T extends z.ZodType>(schema: T, system: string, content: string): Promise<z.infer<T>> {
  const client = new Anthropic();
  try {
    const response = await client.beta.messages.parse({
      model: CLAUDE_MODEL,
      max_tokens: 8000,
      betas: ["server-side-fallback-2026-07-01"],
      fallbacks: "default",
      thinking: { type: "adaptive" },
      output_config: { effort: "medium", format: betaZodOutputFormat(schema) },
      system,
      messages: [{ role: "user", content }],
    });
    if (response.stop_reason === "refusal" || !response.parsed_output) {
      throw new AiError("La IA no pudo responder esta vez. Prueba escribirlo de otra forma.");
    }
    return response.parsed_output as z.infer<T>;
  } catch (e) {
    if (e instanceof AiError) throw e;
    if (e instanceof Anthropic.RateLimitError) throw new AiError(BUSY, 429);
    if (e instanceof Anthropic.APIError) {
      console.error("Claude API", e.status, e.message);
      throw new AiError(RETRY);
    }
    throw e;
  }
}

export const askAi = <T extends z.ZodType>(schema: T, system: string, content: string) =>
  PROVIDER === "claude" ? askClaude(schema, system, content) : askGemini(schema, system, content);

export function aiErrorResponse(e: unknown) {
  if (e instanceof AiError) return fail(e.message, e.status);
  throw e;
}
