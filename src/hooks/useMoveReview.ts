import { useEffect, useMemo, useRef, useState } from "react";
import { getGameStatus } from "../domain/chess/engine";
import { formatFEN } from "../domain/chess/fen";
import { classifyMoveQuality, MOVE_REVIEW_AFTER_DEPTH, MOVE_REVIEW_DEPTH, type MoveQuality } from "../domain/chess/moveQuality";
import type { MoveRecord, Position } from "../domain/chess/types";
import { OfflineEngine, moveToUci, type EngineLine } from "../services/offlineEngine";

export type MoveReview = {
  qualities: readonly (MoveQuality | null)[];
  status: "idle" | "loading" | "ready" | "error";
  error: string | null;
};
type CachedReview = { qualities: (MoveQuality | null)[]; next: number; unavailable: number };
const reviews = new Map<string, CachedReview>();
const MAX_CACHED_GAMES = 8;
const SEARCH_LIMIT_MS = 1200;

export function useMoveReview(positions: Position[], moves: MoveRecord[], enabled: boolean): MoveReview {
  // Clocks do not affect this identity. Equal game records also reuse results
  // across history/result mounts, without persisting engine judgments to disk.
  const startingPosition = positions[0];
  const gameKey = useMemo(() => startingPosition ? `${formatFEN(startingPosition)}|${moves.map(moveToUci).join(" ")}` : "", [startingPosition, moves]);
  const inputs = useRef({ positions, moves });
  inputs.current = { positions, moves };
  const cancel = useRef<(() => void) | null>(null);
  const [visible, setVisible] = useState(() => !document.hidden);
  const [state, setState] = useState<MoveReview & { key: string }>({ key: "", qualities: [], status: "idle", error: null });

  useEffect(() => {
    const pause = () => {
      cancel.current?.();
      setVisible(false);
    };
    const resume = () => setVisible(!document.hidden);
    const visibilityChanged = () => document.hidden ? pause() : resume();
    document.addEventListener("visibilitychange", visibilityChanged);
    window.addEventListener("pagehide", pause);
    window.addEventListener("pageshow", resume);
    document.addEventListener("pause", pause);
    document.addEventListener("resume", resume);
    return () => {
      document.removeEventListener("visibilitychange", visibilityChanged);
      window.removeEventListener("pagehide", pause);
      window.removeEventListener("pageshow", resume);
      document.removeEventListener("pause", pause);
      document.removeEventListener("resume", resume);
    };
  }, []);

  useEffect(() => {
    const { positions: gamePositions, moves: gameMoves } = inputs.current;
    if (!enabled || !visible || !gameKey || gamePositions.length !== gameMoves.length + 1) return;
    let cached = reviews.get(gameKey);
    if (!cached) {
      cached = { qualities: Array<MoveQuality | null>(gameMoves.length).fill(null), next: 0, unavailable: 0 };
    }
    // Refresh LRU ordering. A running hook retains its entry even if evicted.
    reviews.delete(gameKey);
    reviews.set(gameKey, cached);
    if (reviews.size > MAX_CACHED_GAMES) reviews.delete(reviews.keys().next().value!);
    const review = cached;
    const engine = new OfflineEngine();
    const controller = new AbortController();
    let stopped = false;
    let timer: number | undefined;
    const stop = () => {
      stopped = true;
      clearTimeout(timer);
      controller.abort();
      engine.stop();
    };
    cancel.current = stop;
    const publish = (status: MoveReview["status"], error: string | null = null) => {
      if (!stopped) setState({ key: gameKey, qualities: [...review.qualities], status, error });
    };
    const finish = () => {
      publish("ready", review.unavailable ? `${review.unavailable} move${review.unavailable === 1 ? "" : "s"} could not be classified at the required engine depth.` : null);
      engine.stop();
    };
    const reviewNext = async () => {
      if (stopped) return;
      if (review.next >= gameMoves.length) {
        finish();
        return;
      }
      try {
        const index = review.next;
        const before = gamePositions[index];
        const move = gameMoves[index];
        const after = gamePositions[index + 1];
        const beforeResult = await engine.search(formatFEN(gamePositions[0]), gameMoves.slice(0, index).map(moveToUci), SEARCH_LIMIT_MS, controller.signal, { multiPv: 2, depth: MOVE_REVIEW_DEPTH });
        if (stopped) return;
        let quality: MoveQuality | null = null;
        if (beforeResult.lines[0]?.depth === MOVE_REVIEW_DEPTH) {
          const terminal = getGameStatus(after);
          let afterLine: EngineLine | undefined;
          if (terminal.kind === "checkmate") {
            afterLine = { evaluation: 0, mate: 0, depth: MOVE_REVIEW_AFTER_DEPTH, moves: [] };
          } else if (terminal.kind === "stalemate" || terminal.kind === "draw-insufficient-material") {
            afterLine = { evaluation: 0, mate: null, depth: MOVE_REVIEW_AFTER_DEPTH, moves: [] };
          } else {
            const afterResult = await engine.search(formatFEN(gamePositions[0]), gameMoves.slice(0, index + 1).map(moveToUci), SEARCH_LIMIT_MS, controller.signal, { multiPv: 1, depth: MOVE_REVIEW_AFTER_DEPTH });
            afterLine = afterResult.lines[0];
          }
          if (stopped) return;
          if (afterLine) quality = classifyMoveQuality(before, move, beforeResult.lines, afterLine, terminal.kind !== "playing" && terminal.kind !== "check");
        }
        review.qualities[index] = quality;
        review.next = index + 1;
        if (quality === null) review.unavailable += 1;
        publish("loading");
        // Yield between moves; only this sequential task may use this worker.
        timer = window.setTimeout(() => { void reviewNext(); }, 30);
      } catch (error) {
        if (stopped || controller.signal.aborted) return;
        publish("error", error instanceof Error ? error.message : "Move review is unavailable.");
        engine.stop();
      }
    };
    publish(review.next >= gameMoves.length ? "ready" : "loading");
    // Mounting a result must not synchronously start an engine worker.
    timer = window.setTimeout(() => { void reviewNext(); }, 80);
    return () => {
      stop();
      if (cancel.current === stop) cancel.current = null;
    };
  }, [enabled, visible, gameKey]);

  const qualities = state.key === gameKey ? state.qualities : [];
  return {
    qualities,
    status: !enabled || !visible ? "idle" : state.key === gameKey ? state.status : "idle",
    error: state.key === gameKey ? state.error : null,
  };
}
