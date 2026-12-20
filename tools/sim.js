// 헤드리스 시뮬레이션: node tools/sim.js [판수] [시드]
// 같은 config와 battle 로직을 DOM 없이 돌려 스테이지별 승률을 출력한다.
// 주의: 봇은 사람보다 규칙적으로 플레이한다. 사람의 승률은 별도 플레이 테스트로 확인해야 한다.
const path = require("path");
require(path.join(__dirname, "..", "js", "config.js"));
const KDD = require(path.join(__dirname, "..", "js", "battle.js"));
const cfg = globalThis.KDD_CONFIG;
const runs = parseInt(process.argv[2] || "100", 10);
const seed = parseInt(process.argv[3] || "1000", 10);
const targets = { 1: [85, 95], 2: [70, 85], 3: [55, 75] };
for (const s of [1, 2, 3]) {
  const r = KDD.runSim(cfg, s, runs, seed);
  const [lo, hi] = targets[s];
  const ok = r.winRate >= lo && r.winRate <= hi ? "OK" : "목표 밖";
  console.log(`스테이지 ${s}: 승률 ${r.winRate}% (${r.wins}/${r.runs}), 평균 ${r.avgTime}초, 평균 남은 성문 ${r.avgGate}, 목표 ${lo}~${hi}% → ${ok}`);
}
