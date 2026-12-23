import { describe, expect, it } from "vitest";
import { raceModels } from "../../app/lib/ai-race";

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
const opts = { staggerMs: 30, totalMs: 300 };

describe("Carrera entre modelos de IA", () => {
  it("si el primero responde, no usa los demás", async () => {
    const used: string[] = [];
    expect(await raceModels(["a", "b"], async (m) => (used.push(m), m), opts)).toBe("a");
    await wait(50);
    expect(used).toEqual(["a"]);
  });

  it("si el primero se cuelga, responde el segundo y cancela al primero", async () => {
    let cancelled = false;
    const run = (m: string, signal: AbortSignal) =>
      m === "a" ? new Promise<string>(() => signal.addEventListener("abort", () => (cancelled = true))) : Promise.resolve(m);
    expect(await raceModels(["a", "b"], run, opts)).toBe("b");
    expect(cancelled).toBe(true);
  });

  it("si uno falla, pasa al siguiente sin esperar", async () => {
    const started = Date.now();
    const run = async (m: string) => {
      if (m !== "c") throw new Error("503");
      return m;
    };
    expect(await raceModels(["a", "b", "c"], run, { staggerMs: 5000, totalMs: 9000 })).toBe("c");
    expect(Date.now() - started).toBeLessThan(500);
  });

  it("si todos fallan o se cuelgan, avisa", async () => {
    await expect(raceModels(["a", "b"], async () => Promise.reject(new Error("503")), opts)).rejects.toThrow("503");
    await expect(raceModels(["a"], () => new Promise(() => {}), opts)).rejects.toMatchObject({ name: "TimeoutError" });
  });
});
