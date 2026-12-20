/* 꼬마영주디펜스 M1 — 전투 로직(DOM 없음) + 시뮬레이션 봇
   같은 엔진을 브라우저(ui.js)와 헤드리스(tools/sim.js)에서 함께 쓴다. */
(function (global) {
  "use strict";

  function mulberry32(seed) {
    var a = seed >>> 0;
    return function () {
      a |= 0; a = (a + 0x6D2B79F5) | 0;
      var t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function Battle(stage, cfg, rng) {
    this.cfg = cfg;
    this.rng = rng || Math.random;
    this.stage = stage;
    this.gate = cfg.gateHp;
    this.gateMax = cfg.gateHp;
    this.loot = cfg.startLoot;
    this.freeUsed = false;
    this.heroes = [];
    this.enemies = [];
    this.laneSlow = [0, 0, 0];
    this.t = 0;
    this.waveIdx = 0;
    this.phase = "gap"; // gap | wave | card | won | lost
    this.phaseT = cfg.waveGap;
    this.waveT = 0;
    this.spawnQueue = [];
    this.nextWave = this._makeWave(1); // 다음 웨이브 미리보기(레인 예고)
    this.offers = null;                // 3택1 카드
    this.skills = { bombard: 0, heal: 0 };
    this.moveCd = 0;
    this.hid = 1;
    this.mods = {
      atk: { knight: 1, archer: 1, mage: 1 },
      range: { knight: 0, archer: 0, mage: 0 },
      shieldDur: 0, lootMul: 1, respawnCut: 0, bombMul: 1, healMul: 1
    };
    this.result = null;
    this.deaths = 0;
  }

  Battle.prototype._makeWave = function (n) {
    var cfg = this.cfg, defs = cfg.waves[n - 1], q = [];
    if (!defs) return null;
    for (var i = 0; i < defs.length; i++) {
      var type = defs[i][0];
      var cnt = type === "ogre" ? cfg.stages[this.stage].ogre
                                  : Math.round(defs[i][1] * cfg.stages[this.stage].mul);
      for (var j = 0; j < cnt; j++) q.push({ type: type, lane: Math.floor(this.rng() * cfg.laneCount) });
    }
    for (var k = q.length - 1; k > 0; k--) {
      var r = Math.floor(this.rng() * (k + 1)), tmp = q[k]; q[k] = q[r]; q[r] = tmp;
    }
    for (var l = 0; l < q.length; l++) q[l].at = l * cfg.spawnGap + this.rng() * 0.6;
    return q;
  };

  Battle.prototype._stat = function (h, key) {
    var c = this.cfg.heroes[h.type];
    var lv = 1 + this.cfg.lvStep * (h.lv - 1);
    if (key === "hp") return c.hp * lv;
    if (key === "atk") return c.atk * lv * this.mods.atk[h.type];
    if (key === "range") return c.range + this.mods.range[h.type];
    return c[key];
  };

  Battle.prototype.placeHero = function (type, lane, cell) {
    var c = this.cfg;
    if (this.phase === "won" || this.phase === "lost") return false;
    if (!c.heroes[type]) return false;
    if (lane < 0 || lane >= c.laneCount || cell < 0 || cell >= c.heroCells) return false;
    for (var i = 0; i < this.heroes.length; i++) {
      var o = this.heroes[i];
      if (o.lane === lane && o.cell === cell && !o.dead) return false;
    }
    var cost = this.freeUsed ? c.heroes[type].cost : 0;
    if (this.loot < cost) return false;
    this.loot -= cost;
    this.freeUsed = true;
    var h = {
      id: this.hid++, type: type, lane: lane, cell: cell, x: cell + 0.5,
      lv: 1, hp: 0, max: 0, cd: 0, atkCd: 0, shield: 0, dead: false, respawnAt: 0
    };
    h.max = this._stat(h, "hp"); h.hp = h.max;
    this.heroes.push(h);
    return true;
  };

  Battle.prototype.upgradeHero = function (h) {
    if (!h || h.lv >= 3 || h.dead) return false;
    var cost = this.cfg.heroes[h.type].upCost[h.lv - 1];
    if (this.loot < cost) return false;
    this.loot -= cost;
    h.lv++;
    var ratio = h.hp / h.max;
    h.max = this._stat(h, "hp");
    h.hp = h.max * ratio;
    return true;
  };

  Battle.prototype.moveHero = function (h, lane, cell) {
    if (this.moveCd > 0 || !h || h.dead) return false;
    var c = this.cfg;
    if (lane < 0 || lane >= c.laneCount || cell < 0 || cell >= c.heroCells) return false;
    for (var i = 0; i < this.heroes.length; i++) {
      var o = this.heroes[i];
      if (o !== h && o.lane === lane && o.cell === cell && !o.dead) return false;
    }
    h.lane = lane; h.cell = cell; h.x = cell + 0.5;
    this.moveCd = c.moveCd;
    return true;
  };

  Battle.prototype.castHeroSkill = function (h) {
    if (!h || h.dead || h.cd > 0) return false;
    var c = this.cfg.heroes[h.type];
    if (h.type === "knight") {
      h.shield = c.skill.dur + this.mods.shieldDur;
    } else if (h.type === "archer") {
      for (var i = 0; i < this.enemies.length; i++) {
        if (this.enemies[i].lane === h.lane) this.enemies[i].hp -= c.skill.dmg;
      }
    } else if (h.type === "mage") {
      this.laneSlow[h.lane] = this.t + c.skill.dur;
    }
    h.cd = c.skill.cd;
    return true;
  };

  Battle.prototype.castBombard = function (lane) {
    if (this.skills.bombard > 0) return false;
    var dmg = this.cfg.lordSkills.bombard.dmg * this.mods.bombMul;
    for (var i = 0; i < this.enemies.length; i++) {
      if (this.enemies[i].lane === lane) this.enemies[i].hp -= dmg;
    }
    this.skills.bombard = this.cfg.lordSkills.bombard.cd;
    return true;
  };

  Battle.prototype.castHeal = function () {
    if (this.skills.heal > 0) return false;
    var amt = this.cfg.lordSkills.heal.ratio * this.mods.healMul;
    for (var i = 0; i < this.heroes.length; i++) {
      var h = this.heroes[i];
      if (!h.dead) h.hp = Math.min(h.max, h.hp + h.max * amt);
    }
    this.skills.heal = this.cfg.lordSkills.heal.cd;
    return true;
  };

  Battle.prototype.applyCard = function (id) {
    var m = this.mods;
    if (id === "atk_knight") m.atk.knight *= 1.25;
    else if (id === "atk_archer") m.atk.archer *= 1.25;
    else if (id === "atk_mage") m.atk.mage *= 1.25;
    else if (id === "range_mage") m.range.mage += 1;
    else if (id === "shield_dur") m.shieldDur += 1;
    else if (id === "loot_mul") m.lootMul *= 1.2;
    else if (id === "gate_up") { this.gate += 3; this.gateMax += 3; }
    else if (id === "respawn") m.respawnCut += 5;
    else if (id === "bombard_up") m.bombMul *= 1.5;
    else if (id === "heal_up") m.healMul *= 1.5;
  };

  Battle.prototype.chooseCard = function (idx) {
    if (this.phase !== "card" || !this.offers) return false;
    this.applyCard(this.offers[idx].id);
    this.offers = null;
    this.phase = "gap";
    this.phaseT = this.cfg.waveGap;
    return true;
  };

  Battle.prototype._drawCards = function (n) {
    var pool = this.cfg.cards.slice(), out = [];
    for (var i = 0; i < n && pool.length; i++) {
      var j = Math.floor(this.rng() * pool.length);
      out.push(pool.splice(j, 1)[0]);
    }
    return out;
  };

  Battle.prototype._startWave = function () {
    this.spawnQueue = this.nextWave || [];
    this.nextWave = this._makeWave(this.waveIdx + 2);
    this.waveIdx++;
    this.waveT = 0;
    this.phase = "wave";
  };

  Battle.prototype._combat = function (dt) {
    var cfg = this.cfg;
    for (var i = 0; i < this.heroes.length; i++) {
      var h = this.heroes[i];
      if (h.dead || h.atkCd > 0) continue;
      var range = this._stat(h, "range");
      var targets = [];
      for (var j = 0; j < this.enemies.length; j++) {
        var e = this.enemies[j];
        if (e.lane === h.lane && e.x >= h.x && e.x - h.x <= range) targets.push(e);
      }
      if (!targets.length) continue;
      targets.sort(function (a, b) { return a.x - b.x; });
      var dmg = this._stat(h, "atk");
      if (h.type === "mage") {
        var px = targets[0].x;
        for (var k = 0; k < this.enemies.length; k++) {
          var e2 = this.enemies[k];
          if (e2.lane === h.lane && Math.abs(e2.x - px) <= cfg.heroes.mage.splash) e2.hp -= dmg;
        }
      } else {
        targets[0].hp -= dmg;
      }
      h.atkCd = 1 / cfg.heroes[h.type].aps;
    }
    for (var m = 0; m < this.enemies.length; m++) {
      var en = this.enemies[m], ed = cfg.enemies[en.type];
      if (en.atkCd > 0) en.atkCd -= dt;
      var blocker = null;
      for (var n = 0; n < this.heroes.length; n++) {
        var hb = this.heroes[n];
        if (!hb.dead && hb.lane === en.lane && en.x - hb.x > 0 && en.x - hb.x <= 0.6) {
          if (!blocker || hb.x > blocker.x) blocker = hb;
        }
      }
      if (blocker) {
        if (en.atkCd <= 0) {
          var d = ed.atk * (cfg.stages[this.stage].atkMul || 1);
          if (blocker.shield > 0) d *= (1 - cfg.heroes.knight.skill.dr);
          blocker.hp -= d;
          en.atkCd = 1 / ed.aps;
          if (blocker.hp <= 0) {
            blocker.dead = true; this.deaths++;
            blocker.respawnAt = this.t + cfg.replaceWait - this.mods.respawnCut;
          }
        }
      } else {
        en.px = en.x;
        var slow = this.laneSlow[en.lane] > this.t ? cfg.heroes.mage.skill.slow : 1;
        en.x -= ed.spd * slow * dt;
      }
    }
    for (var p = this.enemies.length - 1; p >= 0; p--) {
      var e3 = this.enemies[p], d3 = cfg.enemies[e3.type];
      if (e3.hp <= 0) {
        this.loot += Math.round(d3.loot * this.mods.lootMul);
        this.enemies.splice(p, 1);
      } else if (e3.x <= 0.5) {
        this.gate -= d3.gate;
        this.enemies.splice(p, 1);
      }
    }
    if (this.gate <= 0) {
      this.phase = "lost";
      this.result = { win: false, time: this.t, gate: 0 };
    }
  };

  Battle.prototype.update = function (dt) {
    if (this.phase === "won" || this.phase === "lost") return;
    this.t += dt;
    if (this.skills.bombard > 0) this.skills.bombard -= dt;
    if (this.skills.heal > 0) this.skills.heal -= dt;
    if (this.moveCd > 0) this.moveCd -= dt;
    for (var hi = 0; hi < this.heroes.length; hi++) {
      var h = this.heroes[hi];
      if (h.cd > 0) h.cd -= dt;
      if (h.shield > 0) h.shield -= dt;
      if (h.atkCd > 0) h.atkCd -= dt;
      if (h.dead && this.t >= h.respawnAt) {
        var occupied = false;
        for (var oi = 0; oi < this.heroes.length; oi++) {
          var o = this.heroes[oi];
          if (o !== h && !o.dead && o.lane === h.lane && o.cell === h.cell) occupied = true;
        }
        if (occupied) { h.respawnAt = this.t + 1; }
        else { h.dead = false; h.max = this._stat(h, "hp"); h.hp = h.max; }
      }
    }
    if (this.phase === "gap") {
      this.phaseT -= dt;
      if (this.phaseT <= 0) this._startWave();
    } else if (this.phase === "wave") {
      this.waveT += dt;
      while (this.spawnQueue.length && this.spawnQueue[0].at <= this.waveT) {
        var s = this.spawnQueue.shift();
        this.enemies.push({
          type: s.type, lane: s.lane, x: this.cfg.laneLen,
          hp: this.cfg.enemies[s.type].hp * (this.cfg.stages[this.stage].hpMul || 1), px: this.cfg.laneLen, atkCd: 0
        });
      }
      this._combat(dt);
      if (this.phase === "wave" && !this.spawnQueue.length && !this.enemies.length) {
        if (this.waveIdx >= this.cfg.waves.length) {
          this.phase = "won";
          this.result = { win: true, time: this.t, gate: this.gate };
        } else {
          this.offers = this._drawCards(3);
          this.phase = "card";
        }
      }
    }
  };

  /* ---------- 시뮬레이션 봇: 사람 대신 규칙대로 플레이한다 ---------- */
  function botAct(b) {
    var cfg = b.cfg, lanes = [0, 1, 2];
    function aliveIn(l) {
      return b.heroes.filter(function (h) { return h.lane === l && !h.dead; });
    }
    function threat(l) {
      var n = b.enemies.filter(function (e) { return e.lane === l; }).length;
      var w = b.nextWave || [];
      for (var i = 0; i < w.length; i++) if (w[i].lane === l) n += 0.7;
      return n;
    }
    if (b.phase === "card" && b.offers) {
      var pri = { atk_archer: 6, atk_mage: 6, atk_knight: 5, gate_up: 4, loot_mul: 4, range_mage: 3, bombard_up: 3, heal_up: 3, shield_dur: 2, respawn: 2 };
      var best = 0;
      for (var c = 1; c < b.offers.length; c++) {
        if ((pri[b.offers[c].id] || 0) > (pri[b.offers[best].id] || 0)) best = c;
      }
      b.chooseCard(best);
      return;
    }
    var alive = b.heroes.filter(function (h) { return !h.dead; });
    var order = lanes.slice().sort(function (a, c) { return threat(c) - threat(a); });
    for (var i1 = 0; i1 < order.length; i1++) {
      if (aliveIn(order[i1]).length === 0) b.placeHero("knight", order[i1], cfg.heroCells - 1);
    }
    for (var i2 = 0; i2 < order.length; i2++) {
      var l2 = order[i2], al = aliveIn(l2);
      if (al.length === 0 || al.length >= 3) continue;
      for (var cell = 0; cell < cfg.heroCells - 1; cell++) {
        var taken = al.some(function (h) { return h.cell === cell; });
        if (taken) continue;
        var ty = b.loot >= 70 ? "mage" : (b.loot >= 60 ? "archer" : null);
        if (!ty) break;
        if (b.placeHero(ty, l2, cell)) break;
      }
    }
    if (b.moveCd <= 0) {
      var spare = null;
      for (var i3 = 0; i3 < alive.length; i3++) {
        var h3 = alive[i3];
        if (threat(h3.lane) === 0 && aliveIn(h3.lane).length > 1) { spare = h3; break; }
      }
      if (spare) {
        outer:
        for (var i4 = 0; i4 < order.length; i4++) {
          var l4 = order[i4];
          if (threat(l4) === 0) continue;
          var al4 = aliveIn(l4);
          if (al4.length >= 3) continue;
          for (var cell4 = 0; cell4 < cfg.heroCells; cell4++) {
            var taken4 = al4.some(function (h) { return h.cell === cell4; });
            if (taken4) continue;
            if (b.moveHero(spare, l4, cell4)) break outer;
          }
        }
      }
    }
    var upgradable = alive.filter(function (h) { return h.lv < 3; });
    upgradable.sort(function (a, c) { return threat(c.lane) - threat(a.lane); });
    for (var i5 = 0; i5 < upgradable.length; i5++) {
      var h5 = upgradable[i5];
      var cost = cfg.heroes[h5.type].upCost[h5.lv - 1];
      if (b.loot >= cost + 60) b.upgradeHero(h5);
    }
    for (var i6 = 0; i6 < alive.length; i6++) {
      var h6 = alive[i6];
      if (h6.cd > 0) continue;
      if (h6.type === "knight") {
        var near = b.enemies.some(function (e) { return e.lane === h6.lane && e.x - h6.x > 0 && e.x - h6.x <= 1.2; });
        if (near) b.castHeroSkill(h6);
      } else if (h6.type === "archer") {
        var cnt = b.enemies.filter(function (e) { return e.lane === h6.lane; }).length;
        if (cnt >= 2) b.castHeroSkill(h6);
      } else {
        var nearm = b.enemies.some(function (e) { return e.lane === h6.lane && e.x - h6.x > 0 && e.x - h6.x <= 3.5; });
        if (nearm) b.castHeroSkill(h6);
      }
    }
    if (b.skills.bombard <= 0) {
      var bestLane = -1, bestVal = 0;
      for (var i7 = 0; i7 < lanes.length; i7++) {
        var val = 0, l7 = lanes[i7];
        for (var j7 = 0; j7 < b.enemies.length; j7++) {
          var e7 = b.enemies[j7];
          if (e7.lane === l7 && e7.x < 3) val += (e7.hp > 100 ? 2 : 1);
        }
        if (val > bestVal) { bestVal = val; bestLane = l7; }
      }
      if (bestLane >= 0 && bestVal >= 2) b.castBombard(bestLane);
    }
    if (b.skills.heal <= 0) {
      var hurt = alive.some(function (h) { return h.hp < h.max * 0.5; });
      if (hurt) b.castHeal();
    }
  }

  function runSim(cfg, stage, runs, seed) {
    var wins = 0, tsum = 0, gateSum = 0;
    for (var r = 0; r < runs; r++) {
      var b = new Battle(stage, cfg, mulberry32((seed || 1) + r * 7919));
      var lastAct = -1;
      while (b.phase !== "won" && b.phase !== "lost" && b.t < 600) {
        b.update(0.1);
        if (b.t - lastAct >= 0.5) { lastAct = b.t; botAct(b); }
      }
      if (b.phase === "won") { wins++; tsum += b.t; gateSum += b.gate; }
    }
    return {
      stage: stage, runs: runs, wins: wins,
      winRate: Math.round(wins / runs * 100),
      avgTime: wins ? Math.round(tsum / wins) : 0,
      avgGate: wins ? +(gateSum / wins).toFixed(1) : 0
    };
  }

  global.KDD = { Battle: Battle, botAct: botAct, runSim: runSim, mulberry32: mulberry32 };
  if (typeof module !== "undefined" && module.exports) module.exports = global.KDD;
})(typeof globalThis !== "undefined" ? globalThis : this);
