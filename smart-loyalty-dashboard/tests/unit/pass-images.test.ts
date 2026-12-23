import http from "node:http";
import type { AddressInfo } from "node:net";
import { readFileSync } from "node:fs";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { renderPassImages } from "../../app/lib/apple-pass-images";

// Un logo o portada que no carga no puede dejar al cliente sin tarjeta.
describe("Imágenes de la tarjeta de iPhone", () => {
  const logo = readFileSync("public/brand/mark.png");
  let origin = "";
  const server = http.createServer((req, res) => {
    if (req.url === "/logo.png") return res.writeHead(200, { "content-type": "image/png" }).end(logo);
    if (req.url === "/html.png") return res.writeHead(200, { "content-type": "text/html" }).end("<h1>no</h1>");
    res.writeHead(404).end();
  });
  beforeAll(async () => {
    await new Promise<void>((r) => server.listen(0, "127.0.0.1", r));
    origin = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  });
  afterAll(() => void server.close());

  const company = (extra: object) => ({ id: "abcDEF1234567890", name: "Café", loyalty: { mode: "stamps", rewards: [{ id: "a", title: "Café", stamps: 5 }] }, ...extra });

  it("dibuja el logo, la foto y los sellos", async () => {
    const r = await renderPassImages(company({ logoUrl: "/logo.png", walletCard: { heroUrl: "/logo.png" } }), origin, 2);
    expect(r["logo@2x.png"]?.length).toBeGreaterThan(500);
    expect(r["strip@2x.png"]?.length).toBeGreaterThan(5000);
  });

  it("si el logo o la foto no cargan, la tarjeta sale igual", async () => {
    for (const bad of ["/no-existe.png", "/html.png", "http://127.0.0.1:1/x.png"]) {
      const r = await renderPassImages(company({ logoUrl: bad, walletCard: { heroUrl: bad, wideLogoUrl: bad } }), origin, 2);
      expect(r["icon@2x.png"]?.length).toBeGreaterThan(100);
      expect(r["strip@2x.png"]?.length).toBeGreaterThan(1000);
      expect(r["logo@2x.png"]).toBeUndefined();
    }
  });
});
