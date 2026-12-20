/* 꼬마영주디펜스 M1 — 루프, 입력, 저장, 화면 흐름
   고정 타임스텝(0.1초 논리, 프레임 dt 상한 0.1초), 탭 이탈 시 자동 일시정지. */
(function (global) {
  "use strict";
  var C = global.KDD_CONFIG, KDD = global.KDD, UI = global.KDDUI;
  var STEP = 0.1, MAXDT = 0.1;
  var canvas = document.getElementById("game"), ctx = canvas.getContext("2d");
  var rotateEl = document.getElementById("rotate");
  var W = UI.W, H = UI.H, scale = 1, offX = 0, offY = 0, dpr = 1;

  /* ---------- 저장 (버전 필드 + 마이그레이션) ---------- */
  var SAVE_VERSION = 1;
  function defaultSave() { return { v: SAVE_VERSION, gold: 0, cleared: 0, heroes: ["knight"] }; }
  function migrate(s) {
    if (!s || typeof s !== "object") return defaultSave();
    if (typeof s.v !== "number") s.v = 0;
    if (s.v < 1) { s.gold = +s.gold || 0; s.cleared = +s.cleared || 0; s.heroes = Array.isArray(s.heroes) ? s.heroes : ["knight"]; s.v = 1; }
    if (!Array.isArray(s.heroes) || s.heroes.indexOf("knight") < 0) s.heroes = ["knight"];
    s.heroes = s.heroes.filter(function (h) { return !!C.heroes[h]; });
    s.cleared = Math.max(0, Math.min(3, s.cleared | 0));
    s.gold = Math.max(0, s.gold | 0);
    return s;
  }
  function loadSave() {
    try { var raw = localStorage.getItem(C.saveKey); return raw ? migrate(JSON.parse(raw)) : defaultSave(); }
    catch (e) { return defaultSave(); }
  }
  var saveFailed = false;
  function writeSave() {
    try { localStorage.setItem(C.saveKey, JSON.stringify(G.save)); saveFailed = false; }
    catch (e) { saveFailed = true; }
  }

  /* ---------- 게임 상태 ---------- */
  var G = {
    save: loadSave(), screen: "title", battle: null, stageNo: 1, speed: 1, paused: false,
    sel: null, mode: null, clock: 0, alpha: 0, acc: 0, owned: [], summonT: 0, summonHero: "archer", actions: {}
  };
  global.KDDGame = G; // 디버깅용

  function startStage(n) {
    G.stageNo = n;
    G.owned = UI.HERO_ORDER.filter(function (h) { return G.save.heroes.indexOf(h) >= 0; });
    G.battle = new KDD.Battle(n, C, Math.random);
    G.sel = null; G.mode = null; G.paused = false; G.acc = 0; G.screen = "battle";
  }
  function nextStageNo() { return Math.min(3, G.save.cleared + 1); }

  var A = G.actions;
  A.start = function () { G.screen = "battle"; startStage(nextStageNo()); };
  A.tapCell = function (lane, cell) {
    if (G.mode === "bombard") { return A.tapLane(lane); }
    G.sel = { kind: "cell", lane: lane, cell: cell };
  };
  A.tapHero = function (id) {
    if (G.mode === "bombard") { var h0 = UI.heroById(G.battle, id); return A.tapLane(h0 ? h0.lane : 0); }
    if (G.sel && G.sel.kind === "hero" && G.sel.moving) { G.sel = { kind: "hero", id: id }; return; }
    G.sel = { kind: "hero", id: id };
  };
  A.tapLane = function (lane) {
    if (G.mode === "bombard") { G.battle.castBombard(lane); G.mode = null; return; }
    G.sel = null;
  };
  A.place = function (type) {
    var s = G.sel; if (!s || s.kind !== "cell") return;
    if (G.owned.indexOf(type) < 0) return;
    G.battle.placeHero(type, s.lane, s.cell); G.sel = null;
  };
  A.upgrade = function () { var h = UI.heroById(G.battle, G.sel && G.sel.id); G.battle.upgradeHero(h); };
  A.skill = function () { var h = UI.heroById(G.battle, G.sel && G.sel.id); G.battle.castHeroSkill(h); };
  A.move = function () { if (G.sel && G.sel.kind === "hero") G.sel.moving = !G.sel.moving; };
  A.callWave = function () { if (G.battle.phase === "gap") G.battle.phaseT = 0; };
  A.speed = function () { G.speed = G.speed === 1 ? 2 : 1; };
  A.pause = function () { G.paused = true; };
  A.resume = function () { G.paused = false; };
  A.bombard = function () { G.mode = G.mode === "bombard" ? null : "bombard"; G.sel = null; };
  A.heal = function () { G.battle.castHeal(); };
  A.card = function (i) { G.battle.chooseCard(i); };
  A.retry = function () { startStage(G.stageNo); };
  A.afterWin = function () {
    if (G.stageNo === 1 || G.stageNo === 2) { G.summonHero = G.stageNo === 1 ? "archer" : "mage"; G.summonT = 0; G.screen = "summon"; }
    else G.screen = "end";
  };
  A.afterSummon = function () { G.screen = "battle"; startStage(nextStageNo()); };
  A.reset = function () { G.save = defaultSave(); writeSave(); G.screen = "title"; };

  // 이동 모드: 이동 중에 빈 칸을 누르면 그 칸으로 간다 (tapCell 확장)
  var baseTapCell = A.tapCell;
  A.tapCell = function (lane, cell) {
    if (G.sel && G.sel.kind === "hero" && G.sel.moving) {
      var h = UI.heroById(G.battle, G.sel.id);
      if (G.battle.moveHero(h, lane, cell)) { G.sel = null; }
      return;
    }
    baseTapCell(lane, cell);
  };

  function onBattleEnd() {
    var r = G.battle.result;
    if (r.win) {
      G.save.gold += C.clearGold;
      G.save.cleared = Math.max(G.save.cleared, G.stageNo);
      if (G.stageNo === 1 && G.save.heroes.indexOf("archer") < 0) G.save.heroes.push("archer");
      if (G.stageNo === 2 && G.save.heroes.indexOf("mage") < 0) G.save.heroes.push("mage");
      writeSave();
    }
    G.screen = "result";
  }

  /* ---------- 입력 ---------- */
  canvas.addEventListener("pointerdown", function (e) {
    e.preventDefault();
    var x = (e.clientX - offX) / scale, y = (e.clientY - offY) / scale;
    if (x < 0 || y < 0 || x > W || y > H) return;
    UI.tap(G, x, y);
  });
  function pauseNow() { if (G.screen === "battle" && G.battle && G.battle.phase !== "won" && G.battle.phase !== "lost") G.paused = true; G.mode = null; }
  document.addEventListener("visibilitychange", function () { if (document.hidden) pauseNow(); });
  global.addEventListener("blur", pauseNow);
  global.addEventListener("pagehide", pauseNow);

  /* ---------- 크기 ---------- */
  function resize() {
    dpr = Math.min(global.devicePixelRatio || 1, 3);
    var cw = global.innerWidth, ch = global.innerHeight;
    canvas.width = Math.round(cw * dpr); canvas.height = Math.round(ch * dpr);
    scale = Math.min(cw / W, ch / H);
    offX = (cw - W * scale) / 2; offY = (ch - H * scale) / 2;
    var portrait = ch > cw;
    rotateEl.hidden = !portrait;
    if (portrait) pauseNow();
  }
  global.addEventListener("resize", resize);
  global.addEventListener("orientationchange", resize);
  resize();

  /* ---------- 루프 ---------- */
  var last = 0;
  function frame(ts) {
    var dt = Math.min(MAXDT, (ts - last) / 1000 || 0); last = ts;
    G.clock += dt;
    if (G.screen === "summon") G.summonT += dt;
    if (G.screen === "battle" && !G.paused && rotateEl.hidden) {
      var b = G.battle;
      if (b.phase !== "card" && b.phase !== "won" && b.phase !== "lost") {
        G.acc += dt * G.speed;
        var guard = 0;
        while (G.acc >= STEP && guard++ < 4) { b.update(STEP); G.acc -= STEP; }
      }
      if (b.phase === "won" || b.phase === "lost") onBattleEnd();
    }
    G.alpha = G.paused || G.screen !== "battle" ? 1 : Math.min(1, G.acc / STEP);
    ctx.setTransform(dpr * scale, 0, 0, dpr * scale, offX * dpr, offY * dpr);
    ctx.fillStyle = "#111722"; ctx.fillRect(-offX / scale, -offY / scale, canvas.width / dpr / scale, canvas.height / dpr / scale);
    UI.draw(ctx, G);
    if (saveFailed) { ctx.font = "700 12px system-ui"; ctx.fillStyle = "#ff9a9a"; ctx.textAlign = "left"; ctx.fillText("저장 실패: 브라우저 저장 공간을 확인하세요", 8, H - 6); }
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
})(globalThis);
