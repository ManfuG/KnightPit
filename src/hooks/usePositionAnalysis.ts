import { useEffect, useRef, useState } from "react";
import { getGameStatus } from "../domain/chess/engine";
import { formatFEN } from "../domain/chess/fen";
import type { MoveRecord, Position } from "../domain/chess/types";
import { OfflineEngine, moveToUci, type EngineLine } from "../services/offlineEngine";

export type PositionAnalysis = {
  status: "idle" | "loading" | "ready" | "error";
  lines: EngineLine[];
  error: string | null;
};
const empty: PositionAnalysis = { status: "idle", lines: [], error: null };

export function usePositionAnalysis(position: Position, enabled: boolean, startingPosition?: Position, moves?: MoveRecord[], viewedPly?: number): PositionAnalysis {
  const [visible, setVisible] = useState(() => !document.hidden);
  const [result, setResult] = useState<{ position: Position; analysis: PositionAnalysis } | null>(null);
  const engineRef = useRef<OfflineEngine | null>(null);
  const cacheRef = useRef(new Map<string, EngineLine[]>());

  useEffect(() => {
    const visibility = () => setVisible(!document.hidden);
    const pause = () => { engineRef.current?.stop(); setVisible(false); };
    document.addEventListener("visibilitychange", visibility);
    document.addEventListener("pause", pause);
    document.addEventListener("resume", visibility);
    window.addEventListener("pagehide", pause);
    window.addEventListener("pageshow", visibility);
    return () => {
      document.removeEventListener("visibilitychange", visibility);
      document.removeEventListener("pause", pause);
      document.removeEventListener("resume", visibility);
      window.removeEventListener("pagehide", pause);
      window.removeEventListener("pageshow", visibility);
      engineRef.current?.stop();
    };
  }, []);

  useEffect(() => {
    if (!enabled || !visible) { engineRef.current?.stop(); return; }
    const status = getGameStatus(position);
    if (status.kind !== "playing" && status.kind !== "check") {
      const evaluation = status.kind === "checkmate" ? (status.winner === "white" ? 100 : -100) : 0;
      setResult({ position, analysis: { status: "ready", error: null, lines: [{ evaluation, mate: status.kind === "checkmate" ? 0 : null, depth: 0, moves: [] }] } });
      return;
    }
    const fen = formatFEN(startingPosition ?? position);
    const history = startingPosition && moves ? moves.slice(0, viewedPly ?? moves.length).map(moveToUci) : [];
    const key = `${fen}|${history.join(" ")}`;
    const cached = cacheRef.current.get(key);
    if (cached) {
      setResult({ position, analysis: { status: "ready", lines: cached, error: null } });
      return;
    }
    const controller = new AbortController();
    setResult({ position, analysis: { status: "loading", lines: [], error: null } });
    // Debounce editor changes/replay navigation before starting WASM work.
    const timer = window.setTimeout(() => {
      const engine = engineRef.current ??= new OfflineEngine();
      engine.search(fen, history, 900, controller.signal, { multiPv: 3 }).then(({ lines }) => {
        if (controller.signal.aborted) return;
        if (!lines.length) throw new Error("Engine analysis unavailable");
        const cache = cacheRef.current;
        if (cache.size >= 64) cache.delete(cache.keys().next().value!);
        cache.set(key, lines);
        setResult({ position, analysis: { status: "ready", lines, error: null } });
      }).catch((error: unknown) => {
        if (!controller.signal.aborted) setResult({ position, analysis: { status: "error", lines: [], error: error instanceof Error ? error.message : "Engine analysis unavailable" } });
      });
    }, 120);
    return () => { window.clearTimeout(timer); controller.abort(); };
  }, [enabled, visible, position, startingPosition, moves, viewedPly]);

  if (!enabled || !visible) return empty;
  return result?.position === position ? result.analysis : { status: "loading", lines: [], error: null };
}
