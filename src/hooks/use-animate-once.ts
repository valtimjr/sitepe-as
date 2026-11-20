import { useEffect, useState } from "react";

/**
 * Fica `true` só na primeira vez que `ready` vira verdadeiro (ex.: dados carregados)
 * e volta a `false` depois da animação. Assim sync offline, pull-to-refresh ou
 * re-renderizações não disparam a cascata de novo.
 */
export function useAnimateOnce(ready: boolean, durationMs = 700) {
  const [state, setState] = useState<"idle" | "animating" | "done">("idle");

  useEffect(() => {
    if (state === "idle" && ready) setState("animating");
  }, [ready, state]);

  useEffect(() => {
    if (state !== "animating") return;
    const t = setTimeout(() => setState("done"), durationMs);
    return () => clearTimeout(t);
  }, [state, durationMs]);

  return state === "animating" || (state === "idle" && ready);
}
