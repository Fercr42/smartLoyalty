import { cleanLoyalty } from "./loyalty-mode";
import { cleanRewards } from "./rewards";

// Sellos dibujados uno por uno, como la tarjeta de cartón: los ganados llenos, los que faltan vacíos y el
// regalo en el último. Se usa en la franja de Apple Wallet, en la imagen de la tarjeta y en la vista previa.

export const MAX_DOTS = 30; // con metas más grandes no se distinguen: se muestra solo el número

export type StampProgress = { goal: number; filled: number };

// null si el negocio no usa sellos, no tiene premios o la meta es muy grande para dibujarla.
export function stampProgress(loyalty: unknown, stamps: number): StampProgress | null {
  if (cleanLoyalty(loyalty).mode !== "stamps") return null;
  const rewards = cleanRewards((loyalty as { rewards?: unknown } | null)?.rewards);
  const next = rewards.find((r) => r.stamps > stamps) ?? rewards[rewards.length - 1];
  if (!next || next.stamps > MAX_DOTS) return null;
  return { goal: next.stamps, filled: Math.min(Math.max(stamps, 0), next.stamps) };
}

// Filas y tamaño para que todos los sellos quepan lo más grandes posible.
export function dotLayout(goal: number, width: number, height: number) {
  let best = { perRow: goal, rows: 1, size: 0, gap: 0 };
  for (let rows = 1; rows <= 4; rows++) {
    const perRow = Math.ceil(goal / rows);
    // El espacio entre sellos es una quinta parte de su tamaño.
    const size = Math.floor(Math.min(width / (perRow + (perRow - 1) * 0.2), height / (rows + (rows - 1) * 0.2)));
    if (size > best.size) best = { perRow, rows, size, gap: Math.floor(size * 0.2) };
  }
  return best;
}

const STAR = "M12 3.2l2.7 5.6 6.1.8-4.5 4.2 1.1 6.1L12 17l-5.4 2.9 1.1-6.1L3.2 9.6l6.1-.8z";
const GIFT = "M20 7h-2.6a3 3 0 0 0-5.4-2.6A3 3 0 0 0 6.6 7H4a1 1 0 0 0-1 1v3h8V7h2v4h8V8a1 1 0 0 0-1-1zM4 13v7a1 1 0 0 0 1 1h6v-8H4zm9 8h6a1 1 0 0 0 1-1v-7h-7v8z";

// Solo estilos en línea: también lo dibuja Satori (next/og).
export function StampDots({
  progress,
  width,
  height,
  ink,
  mark,
}: {
  progress: StampProgress;
  width: number;
  height: number;
  ink: string; // color del sello
  mark: string; // color de la estrella sobre el sello
}) {
  const { perRow, rows, size, gap } = dotLayout(progress.goal, width, height);
  const icon = Math.round(size * 0.62);
  return (
    <div style={{ width, height, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap }}>
      {Array.from({ length: rows }, (_, row) => (
        <div key={row} style={{ display: "flex", gap }}>
          {Array.from({ length: Math.min(perRow, progress.goal - row * perRow) }, (_, col) => {
            const n = row * perRow + col + 1;
            const on = n <= progress.filled;
            const gift = n === progress.goal;
            return (
              <div
                key={n}
                style={{
                  width: size,
                  height: size,
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  borderRadius: size,
                  boxSizing: "border-box",
                  border: `${Math.max(1, Math.round(size * 0.045))}px solid ${ink}`,
                  backgroundColor: on ? ink : "rgba(0,0,0,0.14)",
                }}
              >
                {on || gift ? (
                  <svg width={icon} height={icon} viewBox="0 0 24 24">
                    <path d={gift ? GIFT : STAR} fill={on ? mark : ink} />
                  </svg>
                ) : null}
              </div>
            );
          })}
        </div>
      ))}
    </div>
  );
}
