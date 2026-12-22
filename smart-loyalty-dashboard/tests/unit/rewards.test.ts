import { describe, expect, it } from "vitest";
import { cleanRewards, nextRewardText } from "../../app/lib/rewards";
import { messages } from "../../app/i18n/messages";
import { cleanLoyalty, DEFAULT_RULE, pointsFor } from "../../app/lib/loyalty-mode";

const t = messages.es.rewardText;

describe("cleanRewards", () => {
  it("limpia textos, convierte números, ordena por sellos y descarta inválidos", () => {
    const rewards = cleanRewards([
      { id: "b", title: "Platillo", stamps: 10 },
      { id: "a", title: "  Bebida ", stamps: "5" },
      { title: "", stamps: 3 },
      { title: "Cero", stamps: 0 },
      { title: "Demasiado", stamps: 1_000_001 },
    ]);
    expect(rewards).toEqual([
      { id: "a", title: "Bebida", stamps: 5 },
      { id: "b", title: "Platillo", stamps: 10 },
    ]);
  });

  it("acepta máximo 5 premios", () => {
    const many = Array.from({ length: 7 }, (_, i) => ({ id: `r${i}`, title: `Premio ${i}`, stamps: i + 1 }));
    expect(cleanRewards(many)).toHaveLength(5);
  });

  it("devuelve vacío si no es una lista", () => {
    expect(cleanRewards(undefined)).toEqual([]);
    expect(cleanRewards({ title: "x" })).toEqual([]);
  });
});

describe("nextRewardText", () => {
  const rewards = [
    { id: "a", title: "Bebida", stamps: 5 },
    { id: "b", title: "Platillo", stamps: 10 },
  ];

  it("dice cuánto falta para el próximo premio", () => {
    expect(nextRewardText(rewards, 3, t)).toBe("Bebida · faltan 2");
  });

  it("avisa el premio disponible más alto", () => {
    expect(nextRewardText(rewards, 7, t)).toBe("Bebida · ¡Ven a canjearlo!");
    expect(nextRewardText(rewards, 12, t)).toBe("Platillo · ¡Ven a canjearlo!");
    expect(nextRewardText(rewards, 3, messages.en.rewardText)).toBe("Bebida · 2 to go");
  });

  it("sin premios no dice nada", () => {
    expect(nextRewardText([], 4, t)).toBe("");
  });
});

describe("puntos por monto de compra", () => {
  const rule = { points: 1000, per: 5000 };

  it("da puntos proporcionales al monto", () => {
    expect(pointsFor(5000, rule)).toBe(1000);
    expect(pointsFor(12000, rule)).toBe(2400);
    expect(pointsFor(2500, rule)).toBe(500);
    expect(pointsFor(0, rule)).toBe(0);
    expect(pointsFor(-100, rule)).toBe(0);
  });

  it("corrige una configuración inválida", () => {
    expect(cleanLoyalty({})).toEqual({ mode: "points", rule: DEFAULT_RULE, percent: 5, currency: "$" });
    expect(cleanLoyalty({ rule: { points: 0, per: -3 }, currency: " ₡ " })).toEqual({ mode: "points", rule: DEFAULT_RULE, percent: 5, currency: "₡" });
  });
});

import { reviewDelayMinutes } from "../../app/lib/rewards";

describe("retraso de la encuesta de reseña", () => {
  it("son 2 minutos por defecto y entiende el formato viejo en horas", () => {
    expect(reviewDelayMinutes(undefined)).toBe(2);
    expect(reviewDelayMinutes({})).toBe(2);
    expect(reviewDelayMinutes({ delayMinutes: 2 })).toBe(2);
    expect(reviewDelayMinutes({ delayHours: 4 })).toBe(240);
    expect(reviewDelayMinutes({ delayMinutes: 60, delayHours: 4 })).toBe(60);
  });

  it("se mantiene entre 2 minutos y 48 horas", () => {
    expect(reviewDelayMinutes({ delayMinutes: 0.5 })).toBe(2);
    expect(reviewDelayMinutes({ delayMinutes: 99999 })).toBe(2880);
  });
});

import { shouldAskReview } from "../../app/lib/rewards";

describe("volver a pedir la reseña", () => {
  const DAY = 86_400_000;
  const now = Date.UTC(2026, 9, 15);
  const at = (ms: number) => ({ toMillis: () => ms });

  it("se pide la primera vez y nunca más si respondió", () => {
    expect(shouldAskReview({}, now)).toBe(true);
    expect(shouldAskReview({ reviewAnsweredAt: at(now - 30 * DAY), reviewRequestedAt: at(now - 30 * DAY) }, now)).toBe(false);
  });

  it("si no respondió, se vuelve a pedir después de 7 días, hasta 3 veces", () => {
    expect(shouldAskReview({ reviewRequestedAt: at(now - 2 * DAY), reviewRequests: 1 }, now)).toBe(false);
    expect(shouldAskReview({ reviewRequestedAt: at(now - 8 * DAY), reviewRequests: 1 }, now)).toBe(true);
    expect(shouldAskReview({ reviewRequestedAt: at(now - 8 * DAY) }, now)).toBe(true); // pedidos antes de este cambio
    expect(shouldAskReview({ reviewRequestedAt: at(now - 30 * DAY), reviewRequests: 3 }, now)).toBe(false);
  });
});
