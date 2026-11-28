// Runs the browser service against the actual bundled WASM in Node child processes.
// No server, browser automation dependency, or downloaded engine is needed.
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { createRequire } from "node:module";
import { cp, mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { createInterface } from "node:readline";
import { fileURLToPath } from "node:url";
import ts from "typescript";

const root = fileURLToPath(new URL("../", import.meta.url));
const temporary = await mkdtemp(join(tmpdir(), "knightpit-engine-"));
const children = new Set();
let maximumWorkers = 0;
let engine;
let filterOutput = (line) => line;
try {
  await writeFile(join(temporary, "package.json"), '{"type":"commonjs"}');
  for (const name of ["domain/chess/types", "domain/chess/engine", "domain/chess/fen", "domain/chess/moveQuality", "services/offlineEngine"]) {
    const source = (await readFile(join(root, "src", `${name}.ts`), "utf8"))
      .replaceAll("import.meta.env.BASE_URL", '"/"');
    const destination = join(temporary, `${name}.js`);
    await mkdir(dirname(destination), { recursive: true });
    await writeFile(destination, ts.transpileModule(source, {
      compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
    }).outputText);
  }
  await cp(join(root, "public/engine/stockfish-19.0.1"), join(temporary, "engine"), { recursive: true });
  globalThis.window = globalThis;
  globalThis.Worker = class {
    constructor(url) {
      this.child = spawn(process.execPath, [join(temporary, "engine/stockfish-19-lite-single.js")], { stdio: ["pipe", "pipe", "pipe"] });
      children.add(this.child);
      maximumWorkers = Math.max(maximumWorkers, children.size);
      createInterface({ input: this.child.stdout }).on("line", (line) => this.onmessage?.({ data: filterOutput(line) }));
      this.child.stderr.on("data", (chunk) => process.stderr.write(chunk));
      this.child.on("error", () => this.onerror?.());
      this.child.on("exit", (code) => {
        children.delete(this.child);
        if (!this.terminated && code !== 0) this.onerror?.();
      });
      this.child.stdin.on("error", () => {});
    }
    postMessage(command) { this.child.stdin.write(`${command}\n`); }
    terminate() {
      this.terminated = true;
      this.child.kill();
      children.delete(this.child);
    }
  };
  const require = createRequire(import.meta.url);
  const { OfflineEngine, moveToUci } = require(join(temporary, "services/offlineEngine.js"));
  const { applyMove, createInitialPosition, getGameStatus, getLegalMoves } = require(join(temporary, "domain/chess/engine.js"));
  const { formatFEN, parseFEN } = require(join(temporary, "domain/chess/fen.js"));
  const { classifyMoveQuality, MOVE_QUALITY_LABELS } = require(join(temporary, "domain/chess/moveQuality.js"));
  function recordMove(position, uci) {
    const move = getLegalMoves(position).find((candidate) => moveToUci(candidate) === uci);
    assert.ok(move, `Classifier fixture ${uci} must be legal`);
    return { ...move, ply: 1, moveNumber: position.fullmoveNumber, color: position.turn, notation: uci, position: applyMove(position, move) };
  }
  function reviewLine(evaluation, depth, moves, mate = null) {
    return { evaluation, depth, moves, mate };
  }
  const reviewPosition = createInitialPosition();
  const reviewMove = recordMove(reviewPosition, "e2e4");
  const ordinaryBest = [reviewLine(0.3, 10, ["e2e4"]), reviewLine(0.2, 10, ["d2d4"])];
  for (const [evaluation, quality] of [[-3.7, "blunder"], [-1.5, "mistake"], [-0.5, "inaccuracy"], [-0.1, "good"], [0.15, "very-good"]]) {
    assert.equal(classifyMoveQuality(reviewPosition, reviewMove, ordinaryBest, reviewLine(evaluation, 9, [])), quality);
  }
  assert.equal(classifyMoveQuality(reviewPosition, reviewMove, [reviewLine(0.3, 9, ["e2e4"])], reviewLine(0.25, 9, [])), null, "Shallow before results must not produce labels");
  assert.equal(classifyMoveQuality(reviewPosition, reviewMove, ordinaryBest, reviewLine(0.25, 8, [])), null, "Unequal search horizons must not produce labels");
  const clearBest = [ordinaryBest[0], reviewLine(-0.8, 10, ["d2d4"])];
  assert.equal(classifyMoveQuality(reviewPosition, reviewMove, clearBest, reviewLine(0.25, 9, ["e7e5", "g1f3"])), "excellent", "An ordinary best move is not brilliant, even with a clear gap");
  assert.equal(classifyMoveQuality(reviewPosition, reviewMove, [ordinaryBest[0]], reviewLine(0.25, 9, [])), "very-good", "No alternative means no exceptional gap label");
  assert.equal(classifyMoveQuality(reviewPosition, recordMove(reviewPosition, "d2d4"), clearBest, reviewLine(0.25, 9, [])), "very-good", "Exceptional labels require the actual best move");
  // A legal Greek-gift-style bishop sacrifice: Bxh7+, Kxh7, Ng5+.
  // Scores here are deterministic classifier inputs, not asserted engine scores.
  const sacrificePosition = parseFEN("rnbq1rk1/ppp1bppp/4pn2/3p4/3P4/3BPN2/PPP2PPP/RNBQ1RK1 w - - 0 7");
  const sacrificeMove = recordMove(sacrificePosition, "d3h7");
  const sacrificeLines = [reviewLine(0.3, 10, ["d3h7"]), reviewLine(-0.8, 10, ["d3e2"])];
  const sacrificeAfter = reviewLine(0.25, 9, ["g8h7", "f3g5"]);
  assert.equal(classifyMoveQuality(sacrificePosition, sacrificeMove, sacrificeLines, sacrificeAfter), "brilliant");
  assert.equal(classifyMoveQuality(sacrificePosition, sacrificeMove, [sacrificeLines[0], reviewLine(0.25, 10, ["d3e2"])], sacrificeAfter), "very-good", "A sacrifice without an alternative gap is not brilliant");
  assert.equal(classifyMoveQuality(sacrificePosition, sacrificeMove, [reviewLine(5, 10, ["d3h7"]), reviewLine(3.9, 10, ["d3e2"])], reviewLine(4.95, 9, sacrificeAfter.moves)), "excellent", "Already winning positions cannot earn brilliant");
  assert.equal(classifyMoveQuality(sacrificePosition, sacrificeMove, sacrificeLines, reviewLine(-3.7, 9, sacrificeAfter.moves)), "blunder", "An unsound sacrifice is still a blunder");
  assert.equal(classifyMoveQuality(sacrificePosition, sacrificeMove, sacrificeLines, reviewLine(0.25, 9, ["g8h8", "f3g5"])), "excellent", "A continuation without accepting material is not a confirmed sacrifice");
  const blackReviewPosition = reviewMove.position;
  const blackReviewMove = recordMove(blackReviewPosition, "e7e5");
  assert.equal(classifyMoveQuality(blackReviewPosition, blackReviewMove, [reviewLine(-0.3, 10, ["e7e5"])], reviewLine(3.7, 9, [])), "blunder", "Black loss must use Black's perspective");
  assert.equal(classifyMoveQuality(reviewPosition, reviewMove, ordinaryBest, reviewLine(0, 9, [], -2)), "blunder", "Allowing forced mate must register a loss");
  assert.equal(classifyMoveQuality(reviewPosition, reviewMove, ordinaryBest, reviewLine(0.8, 9, [])), "very-good", "Search improvements clamp negative loss to zero");
  for (const [position, uci, mateDistance] of [
    [parseFEN("7k/8/5KQ1/8/8/8/8/8 w - - 0 1"), "g6g7", 1],
    [parseFEN("8/8/8/8/8/5kq1/8/7K b - - 0 1"), "g3g2", -1],
  ]) {
    const move = recordMove(position, uci);
    assert.equal(getGameStatus(move.position).kind, "checkmate");
    assert.equal(classifyMoveQuality(position, move, [reviewLine(0, 10, [uci], mateDistance)], reviewLine(0, 9, [], 0), true), "very-good", "Terminal mate zero must use the side-to-move, not a missing sign");
  }
  assert.equal(new Set(Object.values(MOVE_QUALITY_LABELS).map(({ symbol }) => symbol)).size, 7, "All quality symbols must be distinct");
  assert.deepEqual(Object.values(MOVE_QUALITY_LABELS).map(({ label }) => label), ["Blunder", "Mistake", "Inaccuracy", "Good", "Very good", "Excellent", "Brilliant"]);
  engine = new OfflineEngine();
  const initial = createInitialPosition();
  const fen = formatFEN(initial);
  const signal = new AbortController().signal;
  function assertLines(result, position, count) {
    assert.equal(result.lines.length, count);
    assert.equal(new Set(result.lines.map((line) => line.moves[0])).size, count, "Root alternatives must be distinct");
    assert.equal(new Set(result.lines.map((line) => line.depth)).size, count ? 1 : 0, "Lines must share one complete depth");
    for (const line of result.lines) {
      assert.ok(line.depth > 0);
      assert.ok(Number.isFinite(line.evaluation));
      assert.ok(line.moves.length > 0);
      let current = position;
      for (const uci of line.moves) {
        const move = getLegalMoves(current).find((candidate) => moveToUci(candidate) === uci);
        assert.ok(move, `PV move ${uci} must be legal in ${formatFEN(current)}`);
        current = applyMove(current, move);
      }
    }
    if (count) assert.equal(result.evaluation, result.lines[0].evaluation);
  }
  const three = await engine.search(fen, [], 1_200, signal, { multiPv: 3, depth: 6 });
  assertLines(three, initial, 3);
  assert.equal(three.lines[0].depth, 6);
  // Feed real engine output through a bound/incomplete final iteration: it
  // must retain the earlier complete depth, never mix ranks across depths.
  filterOutput = (line) => /\bdepth 6\b/.test(line) && /\bmultipv 3\b/.test(line)
    ? line.replace(/(score (?:cp|mate) -?\d+)/, "$1 lowerbound") : line;
  const incomplete = await engine.search(fen, [], 1_200, signal, { multiPv: 3, depth: 6 });
  filterOutput = (line) => line;
  assertLines(incomplete, initial, 3);
  assert.equal(incomplete.lines[0].depth, 5);
  const white = await engine.search(fen, [], 200, signal);
  const whiteMove = getLegalMoves(initial).find((move) => moveToUci(move) === white.move);
  assert.ok(whiteMove, "White move must be legal under KnightPit rules");
  assertLines(white, initial, 1);
  const afterWhite = applyMove(initial, whiteMove);
  const black = await engine.search(fen, [white.move], 200, signal);
  assert.ok(getLegalMoves(afterWhite).some((move) => moveToUci(move) === black.move), "Black history move must be legal");
  assertLines(black, afterWhite, 1);
  const blackThree = await engine.search(fen, [white.move], 1_200, signal, { multiPv: 3, depth: 5 });
  assertLines(blackThree, afterWhite, 3);
  // Large material edges make the white-positive convention unambiguous,
  // independently of which root color Stockfish is evaluating.
  for (const turn of ["w", "b"]) {
    const winningWhite = parseFEN(`7k/8/8/8/8/8/Q7/K7 ${turn} - - 0 1`);
    const winningBlack = parseFEN(`7k/7q/8/8/8/8/8/K7 ${turn} - - 0 1`);
    assert.ok((await engine.search(formatFEN(winningWhite), [], 400, signal, { depth: 5 })).evaluation > 0);
    assert.ok((await engine.search(formatFEN(winningBlack), [], 400, signal, { depth: 5 })).evaluation < 0);
  }
  const mate = parseFEN("7k/8/5KQ1/8/8/8/8/8 w - - 0 1");
  const mating = await engine.search(formatFEN(mate), [], 400, signal);
  const matingMove = getLegalMoves(mate).find((move) => moveToUci(move) === mating.move);
  assert.ok(matingMove, "Mating move must be legal");
  assert.equal(getGameStatus(applyMove(mate, matingMove)).kind, "checkmate");
  assertLines(mating, mate, 1);
  assert.equal(mating.lines[0].mate, 1);
  assert.equal(mating.evaluation, 100);
  const blackMate = parseFEN("8/8/8/8/8/5kq1/8/7K b - - 0 1");
  const blackMating = await engine.search(formatFEN(blackMate), [], 400, signal);
  assertLines(blackMating, blackMate, 1);
  assert.equal(blackMating.lines[0].mate, -1);
  assert.equal(blackMating.evaluation, -100);
  const forced = parseFEN("7k/8/5K2/6Q1/8/8/8/8 b - - 0 1");
  const legalCount = getLegalMoves(forced).length;
  assert.equal(legalCount, 1);
  const forcedResult = await engine.search(formatFEN(forced), [], 400, signal, { multiPv: 3, depth: 5 });
  assertLines(forcedResult, forced, legalCount);
  for (const terminal of [
    applyMove(mate, matingMove),
    parseFEN("7k/5K2/6Q1/8/8/8/8/8 b - - 0 1"),
  ]) {
    assert.equal(getLegalMoves(terminal).length, 0);
    const result = await engine.search(formatFEN(terminal), [], 100, signal, { multiPv: 3 });
    assert.deepEqual(result, { move: "", evaluation: null, lines: [] });
  }
  const alreadyCancelled = new AbortController();
  alreadyCancelled.abort();
  await assert.rejects(engine.search(fen, [], 100, alreadyCancelled.signal), { name: "AbortError" });
  const cancelled = new AbortController();
  const previous = engine.search(fen, [], 1_200, cancelled.signal, { multiPv: 3 });
  const rejection = assert.rejects(previous, { name: "AbortError" });
  await new Promise((resolve) => setTimeout(resolve, 30));
  cancelled.abort();
  const replacement = engine.search(fen, [], 200, signal);
  await rejection;
  const fresh = await replacement;
  assert.ok(getLegalMoves(initial).some((move) => moveToUci(move) === fresh.move), "Post-abort move must belong to the new search");
  assertLines(fresh, initial, 1);
  const superseded = engine.search(fen, [], 1_200, signal, { multiPv: 3 });
  const supersededRejection = assert.rejects(superseded, { name: "AbortError" });
  const newest = await engine.search(formatFEN(blackMate), [], 400, signal, { multiPv: 1 });
  await supersededRejection;
  assertLines(newest, blackMate, 1);
  assert.equal(newest.lines[0].mate, -1);
  assert.equal(maximumWorkers, 1);
  console.log(JSON.stringify({ white: white.move, black: black.move, mate: mating.move, afterAbort: fresh.move, maximumWorkers }));
} finally {
  engine?.stop();
  for (const child of children) child.kill();
  await rm(temporary, { recursive: true, force: true });
}
