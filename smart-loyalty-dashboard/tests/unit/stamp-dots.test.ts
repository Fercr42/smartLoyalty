import { describe, expect, it } from "vitest";
import { dotLayout, stampProgress } from "../../app/lib/stamp-dots";
import { walletwalletBody } from "../../app/lib/walletwallet";

const loyalty = { mode: "stamps", rewards: [{ id: "a", title: "Café", stamps: 5 }, { id: "b", title: "Almuerzo", stamps: 10 }] };

describe("Sellos dibujados en la tarjeta", () => {
  it("van hacia el próximo premio y nunca pasan de la meta", () => {
    expect(stampProgress(loyalty, 3)).toEqual({ goal: 5, filled: 3 });
    expect(stampProgress(loyalty, 5)).toEqual({ goal: 10, filled: 5 });
    expect(stampProgress(loyalty, 2000)).toEqual({ goal: 10, filled: 10 });
  });

  it("no se dibujan en puntos, sin premios o con metas enormes", () => {
    expect(stampProgress({ ...loyalty, mode: "points" }, 3)).toBeNull();
    expect(stampProgress({ mode: "stamps", rewards: [] }, 3)).toBeNull();
    expect(stampProgress({ mode: "stamps", rewards: [{ title: "Café", stamps: 500 }] }, 3)).toBeNull();
    expect(stampProgress(undefined, 3)).toBeNull();
  });

  it("siempre caben en la franja", () => {
    for (let goal = 1; goal <= 30; goal++) {
      const { perRow, rows, size, gap } = dotLayout(goal, 343, 103);
      expect(perRow * rows).toBeGreaterThanOrEqual(goal);
      expect(perRow * size + (perRow - 1) * gap).toBeLessThanOrEqual(343);
      expect(rows * size + (rows - 1) * gap).toBeLessThanOrEqual(103);
      expect(size).toBeGreaterThan(20);
    }
  });
});

describe("Promoción en la tarjeta de iPhone", () => {
  const company = { id: "abcDEF1234567890", name: "Café", loyalty };
  const member = "3f9a12bc-1111-4222-8333-444455556666";
  const url = "https://smartloyalty.app/promo/abc/123?src=wallet";

  it("lleva el enlace a la promoción atrás y en el botón", () => {
    const body = walletwalletBody({ ...company, appleWalletPromo: { title: "2x1", at: 1, url } }, member, { stamps: 1 }, "https://smartloyalty.app");
    expect(body.backFields[1].value).toBe(url);
    expect(body.featuredActions?.[0]).toMatchObject({ type: "viewOffersRewards", url });
  });

  it("mandar dos veces la misma promoción cuenta como texto nuevo (si no, el iPhone no avisa)", () => {
    const send = (at: number) =>
      walletwalletBody({ ...company, appleWalletPromo: { title: "2x1", body: "Hoy", at, url } }, member, { stamps: 1 }, "https://smartloyalty.app").backFields[0];
    const [first, again, later] = [send(1_797_984_112_000), send(1_797_984_174_000), send(1_797_984_112_000)];
    expect(again.value).not.toBe(first.value);
    expect(later.value).toBe(first.value); // sumar puntos después no repite el aviso
    expect(first.value.replace(/[\u200b\u200c]/g, "")).toBe("2x1\nHoy");
    expect(first.changeMessage).toBe("%@");
  });

  it("si lo último fue pedir reseña, el botón lleva a calificar hasta que responda", () => {
    const ask = { ...company, reviews: { enabled: true } };
    const applePromo = { title: "¿Cómo te fue?", body: "Califica", at: 5, review: true };
    const tile = (extra: object) =>
      walletwalletBody(ask, member, { stamps: 1, applePromo, ...extra }, "https://smartloyalty.app").featuredActions?.[0].url;
    expect(tile({})).toContain("/encuesta/abcDEF1234567890?m=");
    expect(tile({ reviewAnsweredAt: 9 })).toContain("/join/");
  });

  it("sin promoción, el botón abre la página del negocio", () => {
    const body = walletwalletBody(company, member, { stamps: 1 }, "https://smartloyalty.app");
    expect(body.featuredActions?.[0].url).toBe("https://smartloyalty.app/join/abcDEF1234567890");
    expect(walletwalletBody(company, member, {}, "https://smartloyalty.app", { pro: false })).not.toHaveProperty("featuredActions");
  });
});
