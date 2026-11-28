import { MOVE_QUALITY_LABELS, type MoveQuality } from "../../domain/chess/moveQuality";
import type { MoveRecord } from "../../domain/chess/types";
import { formatClock } from "./ClockPanel";

type MoveListProps = {
  moves: MoveRecord[];
  viewedPly: number;
  livePly: number;
  onSelectPly: (ply: number) => void;
  showTimes?: boolean;
  qualities?: readonly (MoveQuality | null)[];
};

function moveTime(move: MoveRecord): string {
  return typeof move.clockSeconds === "number" && Number.isFinite(move.clockSeconds)
    ? formatClock(move.clockSeconds)
    : "—";
}

export function MoveList({ moves, viewedPly, livePly, onSelectPly, showTimes = false, qualities }: MoveListProps) {
  type ReviewedMove = { move: MoveRecord; quality: MoveQuality | null };
  const rows: { moveNumber: number; white?: ReviewedMove; black?: ReviewedMove }[] = [];
  moves.forEach((move, index) => {
    let row = rows[rows.length - 1];
    if (!row || row.moveNumber !== move.moveNumber) {
      row = { moveNumber: move.moveNumber };
      rows.push(row);
    }
    row[move.color] = { move, quality: qualities?.[index] ?? null };
  });
  const isLive = viewedPly === livePly;
  return (
    <section className="move-list-panel" aria-label="Move list">
      <div className="move-list-heading">
        <h2>Moves</h2>
        {!isLive && <button className="replay-return" type="button" onClick={() => onSelectPly(livePly)}>Return to current</button>}
      </div>
      <div className="move-list" tabIndex={0}>
        {rows.length === 0 && <p className="move-list-empty">Moves will appear here.</p>}
        {rows.map((row) => (
          <div className="move-row" key={row.moveNumber}>
            <span className="move-number">{row.moveNumber}.</span>
            {(["white", "black"] as const).map((color) => {
              const reviewed = row[color];
              const move = reviewed?.move;
              const quality = reviewed?.quality ? MOVE_QUALITY_LABELS[reviewed.quality] : null;
              return (
                <button
                  key={color}
                  type="button"
                  className={`move-button ${move && viewedPly === move.ply ? "selected" : ""}`}
                  aria-label={`Move ${row.moveNumber}, ${color === "white" ? "White" : "Black"} ${move?.notation ?? "not played"}${quality ? `, ${quality.label}` : ""}${showTimes && move ? `, clock ${moveTime(move)}` : ""}`}
                  aria-current={move && viewedPly === move.ply ? "step" : undefined}
                  disabled={!move}
                  onClick={() => move && onSelectPly(move.ply)}
                >
                  {move?.notation ?? "—"}
                  {quality && <span className={`move-quality move-quality-${reviewed!.quality}`} title={quality.label} role="img" aria-label={quality.label}>{quality.symbol}</span>}
                  {showTimes && move && <span className="move-time" title="Clock remaining">{moveTime(move)}</span>}
                </button>
              );
            })}
          </div>
        ))}
      </div>
    </section>
  );
}
