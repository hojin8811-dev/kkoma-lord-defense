/* 꼬마영주디펜스 M1 — 밸런스 설정. 모든 수치는 이 파일에서만 고친다. */
(function () {
  "use strict";
  var G = typeof globalThis !== "undefined" ? globalThis : window;
  G.KDD_CONFIG = {
    version: 1,
    title: "꼬마영주디펜스",
    saveKey: "kdd-save-v1",
    laneCount: 3,
    heroCells: 4,
    laneLen: 8,
    gateHp: 11,
    startLoot: 150,
    clearGold: 200,
    waveGap: 8,
    spawnGap: 1.2,
    replaceWait: 15,
    moveCd: 10,
    heroes: {
      knight: {
        name: "수호기사", tag: "신족", emoji: "🛡️",
        hp: 600, atk: 20, aps: 1.0, range: 1.5, cost: 50, upCost: [40, 70],
        skill: { name: "성스러운 방패", desc: "3초간 받는 피해 70% 감소", dur: 3, dr: 0.7, cd: 12 }
      },
      archer: {
        name: "궁수 장군", tag: "지구", emoji: "🏹",
        hp: 300, atk: 30, aps: 1.2, range: 99, cost: 60, upCost: [40, 70],
        skill: { name: "화살비", desc: "같은 레인의 모든 적에게 100 피해", dmg: 100, cd: 15 }
      },
      mage: {
        name: "엘프 마법사", tag: "이종족", emoji: "🧝",
        hp: 250, atk: 24, aps: 0.8, range: 3.5, splash: 1.0, cost: 70, upCost: [40, 70],
        skill: { name: "혹한의 인장", desc: "레인의 적 4초간 이동속도 50% 감소", dur: 4, slow: 0.5, cd: 14 }
      }
    },
    lvStep: 0.3,
    enemies: {
      dog:  { name: "마견",   emoji: "🐺", hp: 80,  spd: 0.50, gate: 1, loot: 10, atk: 15, aps: 0.8 },
      skel: { name: "해골병", emoji: "💀", hp: 150, spd: 0.35, gate: 1, loot: 15, atk: 15, aps: 0.8 },
      ogre: { name: "오우거", emoji: "👹", hp: 500, spd: 0.25, gate: 2, loot: 40, atk: 15, aps: 0.8 }
    },
    waves: [
      [["dog", 6]],
      [["dog", 8], ["skel", 4]],
      [["skel", 6], ["ogre", 1]]
    ],
    stages: {
      1: { mul: 1.0, ogre: 1, hpMul: 2.8, atkMul: 2.1, name: "균열 외곽" },
      2: { mul: 1.3, ogre: 1, hpMul: 3.1, atkMul: 2.0, name: "폐허 마을" },
      3: { mul: 1.6, ogre: 2, hpMul: 3.1, atkMul: 2.0, name: "썩은 숲" }
    },
    lordSkills: {
      bombard: { name: "성문 포격", emoji: "🎯", dmg: 80, cd: 20, desc: "지정 레인의 모든 적에게 80 피해" },
      heal:    { name: "응급 치유", emoji: "✨", ratio: 0.4, cd: 25, desc: "모든 영웅 최대 체력의 40% 회복" }
    },
    cards: [
      { id: "atk_knight", name: "기사 단련",   desc: "수호기사 공격력 +25%" },
      { id: "atk_archer", name: "화살 강화",   desc: "궁수 공격력 +25%" },
      { id: "atk_mage",   name: "마력 증폭",   desc: "마법사 공격력 +25%" },
      { id: "range_mage", name: "마법 사거리", desc: "마법사 사거리 +1칸" },
      { id: "shield_dur", name: "굳건한 방패", desc: "방패 지속 +1초" },
      { id: "loot_mul",   name: "약탈",       desc: "전리품 획득 +20%" },
      { id: "gate_up",    name: "성문 보수",   desc: "성문 체력 +3" },
      { id: "respawn",    name: "잔불",       desc: "부활 대기 -5초" },
      { id: "bombard_up", name: "포격 강화",   desc: "성문 포격 피해 +50%" },
      { id: "heal_up",    name: "치유 강화",   desc: "응급 치유 효과 +50%" }
    ],
    simTargets: { 1: [85, 95], 2: [70, 85], 3: [55, 75] }
  };
  if (typeof module !== "undefined" && module.exports) module.exports = G.KDD_CONFIG;
})();
