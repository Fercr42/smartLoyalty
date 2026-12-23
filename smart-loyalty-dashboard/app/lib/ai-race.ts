// Carrera entre modelos: empieza el primero y, si falla o tarda más de `staggerMs`, entra el siguiente sin
// cancelar al anterior. Gana la primera respuesta buena. Así un modelo saturado no deja esperando al dueño.
export async function raceModels<T>(
  models: string[],
  run: (model: string, signal: AbortSignal) => Promise<T>,
  { staggerMs, totalMs }: { staggerMs: number; totalMs: number }
): Promise<T> {
  const abort = new AbortController();
  return new Promise<T>((resolve, reject) => {
    let next = 0;
    let running = 0;
    let done = false;
    let lastError: unknown = new Error("Sin modelos");
    let timer: ReturnType<typeof setTimeout> | undefined;

    const finish = (action: () => void) => {
      if (done) return;
      done = true;
      clearTimeout(timer);
      clearTimeout(limit);
      action();
      abort.abort(); // los demás ya no hacen falta
    };
    const limit = setTimeout(() => finish(() => reject(Object.assign(new Error("La IA tardó demasiado"), { name: "TimeoutError" }))), totalMs);

    const start = () => {
      clearTimeout(timer);
      if (done || next >= models.length) return;
      const model = models[next++];
      running++;
      if (next < models.length) timer = setTimeout(start, staggerMs);
      run(model, abort.signal).then(
        (value) => finish(() => resolve(value)),
        (e) => {
          running--;
          lastError = e;
          if (done) return;
          if (next < models.length) start();
          else if (!running) finish(() => reject(lastError));
        }
      );
    };
    start();
  });
}
