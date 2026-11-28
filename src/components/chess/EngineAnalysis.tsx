import { useMemo } from "react";
import { applyMove, formatMove, getLegalMoves } from "../../domain/chess/engine";
import type { Color, Position } from "../../domain/chess/types";
import type { PositionAnalysis } from "../../hooks/usePositionAnalysis";
import { moveToUci, type EngineLine } from "../../services/offlineEngine";

function scoreLabel(line: EngineLine): string {
  if (line.mate !== null) return `${line.evaluation < 0 ? "−" : ""}M${Math.abs(line.mate)}`;
  return `${line.evaluation > 0 ? "+" : ""}${line.evaluation.toFixed(1)}`;
}

export function EvaluationBar({ analysis, orientation }: { analysis: PositionAnalysis; orientation: Color }) {
  const line = analysis.lines[0];
  const score = line?.evaluation ?? 0;
  const ready = analysis.status === "ready" && Boolean(line);
  const whiteShare = line?.mate !== null && line?.mate !== undefined ? (score > 0 ? 1 : 0) : 1 / (1 + Math.exp(-score / 3));
  const whiteAtBottom = orientation === "white";
  const label = ready ? line.mate !== null
    ? `${score < 0 ? "Black" : "White"} ${line.mate === 0 ? "wins by checkmate" : `mates in ${Math.abs(line.mate)}`}`
    : `${scoreLabel(line)} pawns, White perspective`
    : analysis.status === "loading" ? "Calculating evaluation" : "Evaluation unavailable";
  return (
    <div className="evaluation-bar" role={ready ? "meter" : "img"} aria-label="Position evaluation" aria-valuemin={ready ? -10 : undefined} aria-valuemax={ready ? 10 : undefined} aria-valuenow={ready ? Math.max(-10, Math.min(10, score)) : undefined} aria-valuetext={ready ? label : undefined} aria-description={!ready ? label : undefined} title={label}>
      <div className="evaluation-white" style={{ transform: `scaleY(${ready ? whiteShare : .5})`, transformOrigin: whiteAtBottom ? "bottom" : "top" }} />
      <span className={`evaluation-score ${((score >= 0) === whiteAtBottom) ? "at-bottom" : "at-top"} ${score >= 0 ? "on-white" : "on-black"}`}>{ready ? scoreLabel(line) : "—"}</span>
    </div>
  );
}

export function PrincipalVariations({ analysis, position }: { analysis: PositionAnalysis; position: Position }) {
  const variations = useMemo(() => analysis.lines.map((line) => {
    let current = position;
    const notation: string[] = [];
    for (const uci of line.moves.slice(0, 12)) {
      const move = getLegalMoves(current).find((candidate) => moveToUci(candidate) === uci);
      if (!move) break;
      const next = applyMove(current, move);
      const prefix = current.turn === "white" ? `${current.fullmoveNumber}.` : notation.length === 0 ? `${current.fullmoveNumber}…` : "";
      notation.push(`${prefix}${formatMove(move, current, next)}`);
      current = next;
    }
    return notation.join(" ");
  }), [analysis.lines, position]);
  return (
    <section className="engine-analysis" aria-label="Engine lines" aria-busy={analysis.status === "loading"}>
      <div className="engine-analysis-heading"><h2>Engine lines</h2><span>{analysis.status === "ready" && analysis.lines[0]?.depth ? `Depth ${analysis.lines[0].depth}` : ""}</span></div>
      {analysis.status === "ready" && variations.some(Boolean) ? (
        <ol className="principal-variations">
          {analysis.lines.map((line, index) => <li key={line.moves[0] ?? index}><span className="variation-score">{scoreLabel(line)}</span><span className="variation-moves" tabIndex={0}>{variations[index]}</span></li>)}
        </ol>
      ) : <p className="analysis-status" role={analysis.status === "error" ? "status" : undefined}>{analysis.status === "error" ? analysis.error : analysis.status === "ready" ? "Game over" : analysis.status === "loading" ? "Calculating…" : "Analysis unavailable"}</p>}
    </section>
  );
}
