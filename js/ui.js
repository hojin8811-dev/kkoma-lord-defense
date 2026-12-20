/* 꼬마영주디펜스 M1 — 화면 그리기와 터치 처리 (논리 해상도 844x390)
   버튼 영역은 미리 만든 풀(hits)을 재사용해 프레임마다 새 객체를 만들지 않는다. */
(function (global) {
  "use strict";
  var W = 844, H = 390, GX = 50, CW = 88, LY0 = 74, LH = 86, HUD = 44;
  var C = global.KDD_CONFIG;
  var HERO_ORDER = ["knight", "archer", "mage"];

  var hits = [], hitN = 0;
  for (var i = 0; i < 48; i++) hits.push({ x: 0, y: 0, w: 0, h: 0, fn: null, a: 0, b: 0 });
  function hit(x, y, w, h, fn, a, b) {
    var o = hits[hitN++]; o.x = x; o.y = y; o.w = w; o.h = h; o.fn = fn; o.a = a; o.b = b;
  }
  function px(p) { return GX + p * CW; }
  function ly(l) { return LY0 + l * LH; }

  function rr(ctx, x, y, w, h, r, fill, stroke) {
    ctx.beginPath();
    ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
    if (fill) { ctx.fillStyle = fill; ctx.fill(); }
    if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = 2; ctx.stroke(); }
  }
  function text(ctx, s, x, y, size, color, align, weight) {
    ctx.font = (weight || "700") + " " + size + "px system-ui, -apple-system, 'Noto Sans KR', sans-serif";
    ctx.fillStyle = color || "#fff"; ctx.textAlign = align || "left"; ctx.textBaseline = "middle";
    ctx.fillText(s, x, y);
  }
  function button(ctx, x, y, w, h, label, fn, a, b, enabled, sub) {
    var on = enabled !== false;
    rr(ctx, x, y, w, h, 10, on ? "#3b5a8c" : "#3a3f4a", on ? "#8fb4ee" : "#555b69");
    text(ctx, label, x + w / 2, y + h / 2 - (sub ? 8 : 0), 15, on ? "#fff" : "#8b92a1", "center");
    if (sub) text(ctx, sub, x + w / 2, y + h / 2 + 12, 12, on ? "#d9e6ff" : "#777", "center", "500");
    if (on) hit(x, y, w, h, fn, a, b);
  }
  function bar(ctx, x, y, w, h, ratio, color) {
    ctx.fillStyle = "#0008"; ctx.fillRect(x, y, w, h);
    ctx.fillStyle = color; ctx.fillRect(x, y, Math.max(0, Math.min(1, ratio)) * w, h);
  }

  function heroAt(b, lane, cell) {
    for (var i = 0; i < b.heroes.length; i++) {
      var h = b.heroes[i];
      if (h.lane === lane && h.cell === cell && !h.dead) return h;
    }
    return null;
  }
  function heroById(b, id) {
    for (var i = 0; i < b.heroes.length; i++) if (b.heroes[i].id === id) return b.heroes[i];
    return null;
  }

  function drawTitle(ctx, G) {
    ctx.fillStyle = "#1b2433"; ctx.fillRect(0, 0, W, H);
    text(ctx, "🏰", W / 2, 120, 72, "#fff", "center");
    text(ctx, C.title, W / 2, 200, 40, "#ffe08a", "center");
    text(ctx, "마지막 보루를 지켜라", W / 2, 240, 18, "#cfd8e8", "center", "500");
    var a = 0.5 + 0.5 * Math.sin(G.clock * 3);
    ctx.globalAlpha = 0.4 + 0.6 * a;
    text(ctx, "화면을 탭하여 시작", W / 2, 310, 20, "#fff", "center");
    ctx.globalAlpha = 1;
    hit(0, 0, W, H, G.actions.start);
  }

  function drawField(ctx, G) {
    var b = G.battle, i, l, e, h;
    ctx.fillStyle = "#26402e"; ctx.fillRect(0, 0, W, H);
    for (l = 0; l < 3; l++) {
      ctx.fillStyle = l % 2 ? "#2f5238" : "#356043";
      ctx.fillRect(GX, ly(l), CW * 8 + 60, LH);
      ctx.fillStyle = "#0000001f";
      ctx.fillRect(GX, ly(l), CW * 4, LH);
      for (i = 1; i < 4; i++) { ctx.fillStyle = "#ffffff18"; ctx.fillRect(px(i), ly(l), 1, LH); }
    }
    // 성문
    rr(ctx, 4, LY0 - 6, GX - 8, LH * 3 + 12, 8, "#6b4f2e", "#c9a56a");
    text(ctx, "🚪", GX / 2, LY0 + LH * 1.5 - 8, 26, "#fff", "center");
    text(ctx, b.gate > 0 ? Math.ceil(b.gate) + "" : "0", GX / 2, LY0 + LH * 1.5 + 22, 16, "#ffd0d0", "center");
    // 다음 웨이브 예고(레인별 마릿수)
    var cnt = [0, 0, 0], q = b.phase === "wave" ? b.nextWave : b.nextWave, k;
    if (q) for (k = 0; k < q.length; k++) cnt[q[k].lane]++;
    if (q) {
      text(ctx, "다음 웨이브", 800, LY0 - 12, 11, "#ffe08a", "center", "500");
      for (l = 0; l < 3; l++) text(ctx, "⚠ " + cnt[l], 800, ly(l) + LH / 2, 16, cnt[l] ? "#ffd27a" : "#889", "center");
    }
    // 레인 오른쪽(영웅 칸 밖) 터치: 포격 레인 선택에 쓴다
    for (l = 0; l < 3; l++) hit(px(4), ly(l), W - px(4), LH, G.actions.tapLane, l);
    // 빈 칸 터치
    for (l = 0; l < 3; l++) for (i = 0; i < 4; i++) {
      var hh = heroAt(b, l, i);
      if (hh) hit(px(i), ly(l), CW, LH, G.actions.tapHero, hh.id);
      else hit(px(i), ly(l), CW, LH, G.actions.tapCell, l, i);
    }
    // 영웅
    for (i = 0; i < b.heroes.length; i++) {
      h = b.heroes[i];
      var cx = px(h.cell) + CW / 2, cy = ly(h.lane) + LH / 2;
      if (h.dead) {
        text(ctx, "💤", cx, cy, 24, "#fff", "center");
        text(ctx, Math.max(0, Math.ceil(h.respawnAt - b.t)) + "s", cx, cy + 24, 12, "#ccd", "center");
        continue;
      }
      if (G.sel && G.sel.id === h.id) rr(ctx, px(h.cell) + 3, ly(h.lane) + 3, CW - 6, LH - 6, 8, null, "#ffe08a");
      if (h.shield > 0) { ctx.beginPath(); ctx.arc(cx, cy - 4, 30, 0, 6.283); ctx.strokeStyle = "#9fd3ff"; ctx.lineWidth = 3; ctx.stroke(); }
      text(ctx, C.heroes[h.type].emoji, cx, cy - 4, 34, "#fff", "center");
      bar(ctx, cx - 28, cy + 24, 56, 6, h.hp / h.max, "#5ad67d");
      text(ctx, "Lv" + h.lv, cx - 26, cy - 30, 11, "#fff", "left");
      if (h.cd > 0) text(ctx, Math.ceil(h.cd) + "", cx + 26, cy - 30, 11, "#ffd27a", "right");
    }
    // 적
    var al = G.alpha;
    for (i = 0; i < b.enemies.length; i++) {
      e = b.enemies[i];
      var d = C.enemies[e.type], x = px(e.px + (e.x - e.px) * al), y = ly(e.lane) + LH / 2;
      var mhp = d.hp * (C.stages[b.stage].hpMul || 1);
      text(ctx, d.emoji, x, y - 4, e.type === "ogre" ? 40 : 30, "#fff", "center");
      bar(ctx, x - 20, y + 22, 40, 5, e.hp / mhp, "#e46060");
    }
    // 웨이브 사이 얼음 효과
    for (l = 0; l < 3; l++) if (b.laneSlow[l] > b.t) { ctx.fillStyle = "#9fd3ff22"; ctx.fillRect(GX, ly(l), CW * 8, LH); }
  }

  function drawHud(ctx, G) {
    var b = G.battle;
    ctx.fillStyle = "#101826e6"; ctx.fillRect(0, 0, W, HUD);
    text(ctx, "💰 " + b.loot, 12, 22, 17, "#ffe08a");
    text(ctx, "🚪 " + Math.max(0, Math.ceil(b.gate)) + "/" + b.gateMax, 110, 22, 17, "#ffd0d0");
    var wv = Math.min(b.waveIdx + (b.phase === "gap" ? 1 : 0), 3);
    text(ctx, C.stages[b.stage].name + " · 웨이브 " + wv + "/3", 220, 22, 15, "#fff", "left", "500");
    if (b.phase === "gap") {
      button(ctx, 440, 0, 128, HUD, "▶ 지금 시작", G.actions.callWave, 0, 0, true, Math.ceil(b.phaseT) + "초 뒤 자동");
    }
    button(ctx, 700, 0, 64, HUD, G.speed === 2 ? "⏩×2" : "▶×1", G.actions.speed);
    button(ctx, 772, 0, 64, HUD, "⏸", G.actions.pause);
    if (b.heroes.length === 0 && b.stage === 1) text(ctx, "빈 칸을 눌러 영웅을 배치하세요 (첫 영웅은 무료)", W / 2, HUD + 16, 15, "#fff", "center", "500");
  }

  function drawLord(ctx, G) {
    var b = G.battle, s = b.skills, L = C.lordSkills;
    var bomb = s.bombard <= 0, heal = s.heal <= 0;
    button(ctx, 686, 338, 72, 48, L.bombard.emoji + " 포격", G.actions.bombard, 0, 0, bomb && b.phase === "wave",
      bomb ? (G.mode === "bombard" ? "레인 선택" : "준비됨") : Math.ceil(s.bombard) + "초");
    button(ctx, 766, 338, 72, 48, L.heal.emoji + " 치유", G.actions.heal, 0, 0, heal && b.heroes.length > 0,
      heal ? "준비됨" : Math.ceil(s.heal) + "초");
    if (G.mode === "bombard") {
      text(ctx, "포격할 레인을 누르세요", W / 2, HUD + 16, 15, "#ffe08a", "center");
    }
  }

  function drawPopup(ctx, G) {
    var b = G.battle, sel = G.sel;
    if (!sel) return;
    var x, y, bw = 76, bh = 48, gap = 6, i;
    if (sel.kind === "cell") {
      var owned = G.owned, n = owned.length;
      x = Math.min(W - (n * (bw + gap)) - 4, px(sel.cell)); y = Math.min(ly(sel.lane) + LH + 4, 338 - bh);
      if (ly(sel.lane) + LH + bh > 338) y = ly(sel.lane) - bh - 4;
      rr(ctx, x - 4, y - 4, n * (bw + gap) + 2, bh + 8, 10, "#0c1220e6", "#5f7fb5");
      for (i = 0; i < n; i++) {
        var t = owned[i], d = C.heroes[t], cost = b.freeUsed ? d.cost : 0;
        button(ctx, x + i * (bw + gap), y, bw, bh, d.emoji + " " + d.name.slice(0, 3), G.actions.place, t, 0, b.loot >= cost, cost ? cost + "" : "무료");
      }
    } else if (sel.kind === "hero") {
      var h = heroById(b, sel.id);
      if (!h) { G.sel = null; return; }
      var d2 = C.heroes[h.type];
      x = Math.min(W - 3 * (bw + gap) - 4, px(h.cell)); y = Math.min(ly(h.lane) + LH + 4, 338 - bh);
      if (ly(h.lane) + LH + bh > 338) y = ly(h.lane) - bh - 4;
      rr(ctx, x - 4, y - 4, 3 * (bw + gap) + 2, bh + 8, 10, "#0c1220e6", "#5f7fb5");
      var up = h.lv < 3 ? d2.upCost[h.lv - 1] : 0;
      button(ctx, x, y, bw, bh, h.lv < 3 ? "강화" : "최대", G.actions.upgrade, 0, 0, h.lv < 3 && b.loot >= up, h.lv < 3 ? up + "" : "Lv3");
      button(ctx, x + bw + gap, y, bw, bh, "스킬", G.actions.skill, 0, 0, h.cd <= 0 && b.phase === "wave", h.cd > 0 ? Math.ceil(h.cd) + "초" : d2.skill.name.slice(0, 4));
      button(ctx, x + 2 * (bw + gap), y, bw, bh, sel.moving ? "칸 선택" : "이동", G.actions.move, 0, 0, b.moveCd <= 0, b.moveCd > 0 ? Math.ceil(b.moveCd) + "초" : "");
    }
  }

  function drawCards(ctx, G) {
    var b = G.battle;
    ctx.fillStyle = "#000a"; ctx.fillRect(0, 0, W, H);
    text(ctx, "강화 카드를 하나 고르세요", W / 2, 54, 22, "#ffe08a", "center");
    for (var i = 0; i < b.offers.length; i++) {
      var x = 70 + i * 240, y = 100, c = b.offers[i];
      rr(ctx, x, y, 224, 190, 14, "#2a3a5c", "#8fb4ee");
      text(ctx, c.name, x + 112, y + 54, 22, "#fff", "center");
      text(ctx, c.desc, x + 112, y + 110, 16, "#d9e6ff", "center", "500");
      text(ctx, "선택", x + 112, y + 160, 15, "#ffe08a", "center");
      hit(x, y, 224, 190, G.actions.card, i);
    }
  }

  function drawPause(ctx, G) {
    ctx.fillStyle = "#000b"; ctx.fillRect(0, 0, W, H);
    text(ctx, "일시정지", W / 2, 130, 30, "#fff", "center");
    button(ctx, W / 2 - 90, 190, 180, 56, "계속하기", G.actions.resume);
    button(ctx, W / 2 - 90, 258, 180, 48, "스테이지 다시 하기", G.actions.retry);
  }

  function drawResult(ctx, G) {
    var r = G.battle.result;
    ctx.fillStyle = "#1b2433"; ctx.fillRect(0, 0, W, H);
    if (r.win) {
      text(ctx, "🎉 승리!", W / 2, 80, 36, "#ffe08a", "center");
      text(ctx, "걸린 시간 " + Math.round(r.time) + "초 · 남은 성문 " + Math.ceil(r.gate), W / 2, 140, 18, "#fff", "center", "500");
      text(ctx, "보상 💰 " + C.clearGold + " 금화 (보유 " + G.save.gold + ")", W / 2, 180, 18, "#ffe08a", "center", "500");
      text(ctx, "쓰러진 영웅 " + G.battle.deaths + "번", W / 2, 215, 15, "#cfd8e8", "center", "500");
      button(ctx, W / 2 - 90, 260, 180, 56, G.stageNo < 3 ? "다음으로" : "마무리", G.actions.afterWin);
    } else {
      text(ctx, "💥 패배", W / 2, 90, 36, "#ff9a9a", "center");
      text(ctx, "성문이 무너졌어요. 배치와 카드를 바꿔 다시 도전하세요.", W / 2, 150, 17, "#fff", "center", "500");
      button(ctx, W / 2 - 90, 220, 180, 56, "다시 도전", G.actions.retry);
    }
  }

  function drawSummon(ctx, G) {
    var t = G.summonT, hid = G.summonHero, d = C.heroes[hid];
    ctx.fillStyle = "#120d24"; ctx.fillRect(0, 0, W, H);
    text(ctx, "이계의 문이 열린다…", W / 2, 50, 20, "#c9b8ff", "center", "500");
    var r = 30 + Math.min(t, 2.2) * 38 + Math.sin(t * 8) * 4;
    ctx.beginPath(); ctx.arc(W / 2, 190, r, 0, 6.283);
    ctx.fillStyle = "rgba(160,120,255," + Math.min(0.5, t * 0.25) + ")"; ctx.fill();
    ctx.strokeStyle = "#d7c8ff"; ctx.lineWidth = 3; ctx.stroke();
    if (t > 2.4) {
      text(ctx, d.emoji, W / 2, 190, 80, "#fff", "center");
      text(ctx, d.name + " (" + d.tag + ")", W / 2, 285, 24, "#ffe08a", "center");
      text(ctx, d.skill.name + " — " + d.skill.desc, W / 2, 318, 14, "#cfd8e8", "center", "500");
      button(ctx, W / 2 - 90, 336, 180, 48, "보루에 합류", G.actions.afterSummon);
    } else {
      text(ctx, "소환 중…", W / 2, 190, 22, "#fff", "center");
    }
  }

  function drawEnd(ctx, G) {
    ctx.fillStyle = "#1b2433"; ctx.fillRect(0, 0, W, H);
    text(ctx, "M1 끝! 🏰", W / 2, 90, 38, "#ffe08a", "center");
    text(ctx, "스테이지 1~3을 모두 지켜냈어요.", W / 2, 150, 18, "#fff", "center", "500");
    text(ctx, "보유 금화 " + G.save.gold + " · 영웅 " + G.save.heroes.length + "명", W / 2, 190, 17, "#cfd8e8", "center", "500");
    button(ctx, W / 2 - 100, 240, 200, 56, "처음부터 다시", G.actions.reset);
  }

  var UI = {
    draw: function (ctx, G) {
      hitN = 0;
      ctx.clearRect(0, 0, W, H);
      switch (G.screen) {
        case "title": drawTitle(ctx, G); break;
        case "battle":
          drawField(ctx, G); drawHud(ctx, G); drawLord(ctx, G); drawPopup(ctx, G);
          if (G.battle.phase === "card") { hitN = 0; drawCards(ctx, G); }
          if (G.paused) { hitN = 0; drawPause(ctx, G); }
          break;
        case "result": drawResult(ctx, G); break;
        case "summon": drawSummon(ctx, G); break;
        case "end": drawEnd(ctx, G); break;
      }
    },
    tap: function (G, x, y) {
      for (var i = hitN - 1; i >= 0; i--) {
        var o = hits[i];
        if (x >= o.x && x <= o.x + o.w && y >= o.y && y <= o.y + o.h) { o.fn(o.a, o.b); return true; }
      }
      if (G.screen === "battle") { G.sel = null; G.mode = null; }
      return false;
    },
    heroById: heroById, heroAt: heroAt, W: W, H: H, LY0: LY0, LH: LH, HERO_ORDER: HERO_ORDER
  };
  global.KDDUI = UI;
})(globalThis);
