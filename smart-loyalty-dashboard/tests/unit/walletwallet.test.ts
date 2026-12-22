import { afterEach, describe, expect, it } from "vitest";
import { nearestPreset, walletwalletBody } from "../../app/lib/walletwallet";
import { walletwalletReady } from "../../app/lib/walletwallet-config";

const COMPANY = "abcDEF1234567890";
const MEMBER = "3f9a12bc-1111-4222-8333-444455556666";
const ORIGIN = "https://smartloyalty.app";

const company = {
  id: COMPANY,
  name: "Café Aroma",
  brandColor: "#0e7c66",
  description: "Café de especialidad",
  loyalty: { rewards: [{ id: "r1", title: "Café gratis", stamps: 500 }], mode: "points" },
  reviews: { enabled: true },
  location: { lat: 9.93, lng: -84.08 },
  walletCard: { links: [{ label: "WhatsApp", url: "https://wa.me/50688887777" }] },
};
const images = { icon: "data:image/png;base64,AAAA", logo: "data:image/png;base64,BBBB", strip: "data:image/png;base64,CCCC" };

describe("WalletWallet: pase del cliente", () => {
  it("lleva los datos del cliente, el QR y el diseño del negocio", () => {
    const body = walletwalletBody(company, MEMBER, { stamps: 120, name: "Ana" }, ORIGIN, { images });
    expect(body.organizationName).toBe("Café Aroma");
    expect(body.barcodeValue).toBe(MEMBER);
    expect(body.barcodeFormat).toBe("QR");
    expect(body.barcodeAltText).toBe("3F9A12BC");
    expect(body.color).toBe("#0e7c66");
    expect(body.stripURL).toBe(images.strip);
    expect(body.iconURL).toBe(images.icon);
    expect(body.locations?.[0]).toMatchObject({ latitude: 9.93, longitude: -84.08 });
    // Con franja: saldo arriba a la derecha, cliente y premio debajo.
    expect(body.headerFields[0].value).toContain("120");
    expect(body.headerFields[0].changeMessage).toContain("%@");
    expect(body.primaryFields).toEqual([]);
    expect(body.secondaryFields.map((f) => f.value)).toContain("Ana");
    expect(body.secondaryFields).toHaveLength(2);
    expect(body.backFields.at(-1)?.value).toBe("3F9A12BC");
    expect(JSON.stringify(body)).not.toContain("serialNumber");
  });

  it("sin Pro no manda imágenes ni color propio, pero sí el color fijo más parecido", () => {
    const body = walletwalletBody(company, MEMBER, { stamps: 0 }, ORIGIN, { images, pro: false });
    expect(body).not.toHaveProperty("color");
    expect(body).not.toHaveProperty("stripURL");
    expect(body).not.toHaveProperty("logoURL");
    expect(body.colorPreset).toBe("green");
    // Sin franja, el saldo va en grande.
    expect(body.primaryFields[0].value).toContain("0");
    expect(body.headerFields).toEqual([]);
  });

  it("siempre tiene logoText o un campo principal (WalletWallet lo exige)", () => {
    const noRewards = { ...company, name: "Restaurante y Bar Los Potrillos de Don Fernando", loyalty: { mode: "stamps", rewards: [] } };
    const body = walletwalletBody(noRewards, MEMBER, { stamps: 0 }, ORIGIN, { pro: false });
    expect(body.primaryFields.length || body.logoText).toBeTruthy();

    // Nombre largo con logo y franja (falló con Rancho Potrillos): el nombre no cabe junto al saldo.
    const long = { ...company, name: "Rancho Potrillos de Don Fernando" };
    const full = walletwalletBody(long, MEMBER, { stamps: 0 }, ORIGIN, { images });
    expect(full.primaryFields).toEqual([]);
    expect(full.logoText).toBe("\u00a0");
    // Logo ancho: el nombre ya va dentro del logo.
    const wide = { ...company, walletCard: { wideLogoUrl: "https://example.com/ancho.png" } };
    expect(walletwalletBody(wide, MEMBER, { stamps: 0 }, ORIGIN, { images }).logoText).toBeTruthy();
  });

  it("respeta los límites de WalletWallet", () => {
    const many = {
      ...company,
      walletCard: { info: Array.from({ length: 15 }, (_, i) => ({ label: `Dato ${i}`, value: "x".repeat(400) })) },
    };
    const body = walletwalletBody(many, MEMBER, { stamps: 0, applePromo: { title: "Promo", body: "y".repeat(600), at: 1 } }, ORIGIN);
    expect(body.backFields.length).toBeLessThanOrEqual(10);
    expect(body.backFields.at(-1)?.value).toBe("3F9A12BC");
    for (const f of body.backFields) expect([...f.value].length).toBeLessThanOrEqual(256);
  });
});

describe("WalletWallet: configuración", () => {
  const before = process.env.WALLETWALLET_API_KEY;
  afterEach(() => {
    if (before === undefined) delete process.env.WALLETWALLET_API_KEY;
    else process.env.WALLETWALLET_API_KEY = before;
  });

  it("solo se activa con una llave ww_live_ válida", () => {
    process.env.WALLETWALLET_API_KEY = "";
    expect(walletwalletReady()).toBe(false);
    process.env.WALLETWALLET_API_KEY = "algo-pegado-mal";
    expect(walletwalletReady()).toBe(false);
    process.env.WALLETWALLET_API_KEY = ` ww_live_${"a1".repeat(16)} `;
    expect(walletwalletReady()).toBe(true);
  });

  it("elige el color fijo más parecido", () => {
    expect(nearestPreset("#1d4ed8")).toBe("blue");
    expect(nearestPreset("#dc2626")).toBe("red");
    expect(nearestPreset("#000000")).toBe("dark");
    expect(nearestPreset("#ea580c")).toBe("orange");
  });
});
