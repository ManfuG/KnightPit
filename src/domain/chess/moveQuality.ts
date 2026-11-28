import { applyMove, getLegalMoves, PIECE_VALUES } from "./engine";
import type { Color, MoveRecord, Position } from "./types";
import type { EngineLine } from "../../services/offlineEngine";
import { moveToUci } from "../../services/offlineEngine";

export type MoveQuality = "blunder" | "mistake" | "inaccuracy" | "good" | "very-good" | "excellent" | "brilliant";

export const MOVE_QUALITY_LABELS: Record<MoveQuality, { symbol: string; label: string }> = {
  blunder: { symbol: "??", label: "Blunder" },
  mistake: { symbol: "?", label: "Mistake" },
  inaccuracy: { symbol: "?!", label: "Inaccuracy" },
  good: { symbol: "✓", label: "Good" },
  "very-good": { symbol: "!", label: "Very good" },
  excellent: { symbol: "★", label: "Excellent" },
  brilliant: { symbol: "!!", label: "Brilliant" },
};

export const MOVE_REVIEW_DEPTH = 10;
export const MOVE_REVIEW_AFTER_DEPTH = MOVE_REVIEW_DEPTH - 1;
const MATE_CP = 100_000;

function centipawns(line: EngineLine, position: Position): number {
  if (line.mate === 0) return position.turn === "white" ? -MATE_CP : MATE_CP;
  return line.mate === null ? line.evaluation * 100 : Math.sign(line.mate) * MATE_CP;
}

function material(position: Position, color: Color): number {
  return position.board.reduce((balance, piece) => balance + (piece ? PIECE_VALUES[piece.type] * (piece.color === color ? 1 : -1) : 0), 0);
}

function sacrificesMaterial(before: Position, move: MoveRecord, continuation: readonly string[]): boolean {
  if (continuation.length < 2) return false;
  let position = move.position;
  for (let index = 0; index < 2; index += 1) {
    const reply = getLegalMoves(position).find((candidate) => moveToUci(candidate) === continuation[index]);
    if (!reply) return false;
    if (index === 0) {
      const offered = position.board[reply.to];
      if (!offered || offered.color !== move.color || offered.type === "pawn" || offered.type === "king") return false;
    }
    position = applyMove(position, reply);
  }
  return material(position, move.color) <= material(before, move.color) - 2;
}

/**
 * Conservative engine heuristic, not an objective statement about a move.
 * Compare depth-10 best-before with depth-9 best-after: the played move consumes
 * one ply, so both searches have the same root horizon. A shallower/time-limited
 * result stays unclassified. Terminal after-positions are exact at any depth.
 * Scores are mover-relative centipawns; mates map to +/-100000. Winning chance
 * is the explicit logistic approximation 1 / (1 + exp(-cp / 400)), not a measured
 * probability. Clamp both losses at zero to tolerate search disagreement.
 * Blunder: >=200cp AND >=20 percentage points lost; Mistake: >=100cp AND >=10pp;
 * Inaccuracy: >=50cp AND >=4pp. Remaining moves are Good, or Very good at <=25cp
 * loss. Positive exceptional labels require the played move to be the engine's
 * first choice, no mate scores, and <=10cp loss: Excellent also needs a >=50cp
 * best-vs-second gap. Brilliant needs >=100cp gap, a nontrivial balanced starting
 * evaluation (-150..150cp), >=-25cp after, and the opponent's best reply captures
 * a non-pawn/non-king piece. After the following best reply the mover must remain
 * down >=2 material points relative to before the move (so ordinary exchanges or
 * immediately recovered material do not qualify). No alternative => no gap label.
 */
export function classifyMoveQuality(
  before: Position,
  move: MoveRecord,
  beforeLines: readonly EngineLine[],
  afterLine: EngineLine,
  terminalAfter = false,
): MoveQuality | null {
  const best = beforeLines[0];
  if (!best || best.depth !== MOVE_REVIEW_DEPTH || (!terminalAfter && afterLine.depth !== MOVE_REVIEW_AFTER_DEPTH)) return null;
  const sign = move.color === "white" ? 1 : -1;
  const bestCp = centipawns(best, before) * sign;
  const afterCp = centipawns(afterLine, move.position) * sign;
  if (!Number.isFinite(bestCp) || !Number.isFinite(afterCp)) return null;
  const cpLoss = Math.max(0, bestCp - afterCp);
  const chance = (cp: number) => 1 / (1 + Math.exp(-cp / 400));
  const chanceLoss = Math.max(0, chance(bestCp) - chance(afterCp));
  if (cpLoss >= 200 && chanceLoss >= 0.2) return "blunder";
  if (cpLoss >= 100 && chanceLoss >= 0.1) return "mistake";
  if (cpLoss >= 50 && chanceLoss >= 0.04) return "inaccuracy";

  const alternative = beforeLines[1];
  if (cpLoss <= 10 && best.mate === null && afterLine.mate === null && best.moves[0] === moveToUci(move)
    && alternative?.depth === MOVE_REVIEW_DEPTH && alternative.mate === null) {
    const gap = bestCp - centipawns(alternative, before) * sign;
    if (gap >= 100 && Math.abs(bestCp) <= 150 && afterCp >= -25 && sacrificesMaterial(before, move, afterLine.moves)) return "brilliant";
    if (gap >= 50) return "excellent";
  }
  return cpLoss <= 25 ? "very-good" : "good";
}
