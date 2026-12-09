(function (global) {
  "use strict";

  const MR = (global.MidnightRadio = global.MidnightRadio || {});

  const SKY_W = 960;
  const SKY_H = 220;
  const SCOPE_W = 420;
  const SCOPE_H = 84;

  function lerp(a, b, t) {
    return a + (b - a) * t;
  }

  function lerpColor(hexA, hexB, t) {
    const a = parseInt(hexA.slice(1), 16);
    const b = parseInt(hexB.slice(1), 16);
    const r = Math.round(lerp((a >> 16) & 255, (b >> 16) & 255, t));
    const g = Math.round(lerp((a >> 8) & 255, (b >> 8) & 255, t));
    const bl = Math.round(lerp(a & 255, b & 255, t));
    return `rgb(${r},${g},${bl})`;
  }

  class RadioVisuals {
    constructor(skyCanvas, scopeCanvas) {
      this.skyCanvas = skyCanvas;
      this.skyCtx = skyCanvas.getContext("2d");
      this.scopeCanvas = scopeCanvas;
      this.scopeCtx = scopeCanvas.getContext("2d");

      this.dawnProgress = 0;
      this.targetDawn = 0;
      this.busX = 120;
      this.trainX = -180;
      this.motes = [];
      this.shootingStar = null;
      this.nextShootAt = 4000;

      // Distant skyline silhouettes
      this.farBuildings = Array.from({ length: 24 }, (_, i) => ({
        x: i * 42 - 8,
        w: 36 + ((i * 13) % 18),
        h: 58 + ((i * 29) % 72)
      }));

      // Foreground buildings with landmark assignments
      this.buildings = [
        { x: 10, w: 62, h: 112, landmark: null, roof: "flat" },
        { x: 78, w: 74, h: 138, landmark: "hospital", roof: "cross" },
        { x: 160, w: 58, h: 94, landmark: "konbini", roof: "flat" },
        { x: 226, w: 68, h: 122, landmark: "balcony", roof: "gable" },
        { x: 302, w: 56, h: 150, landmark: "tower", roof: "antenna" },
        { x: 366, w: 72, h: 102, landmark: null, roof: "watertower" },
        { x: 446, w: 64, h: 128, landmark: null, roof: "flat" },
        { x: 518, w: 70, h: 96, landmark: "bakery", roof: "chimney" },
        { x: 596, w: 66, h: 142, landmark: "apartment", roof: "flat" },
        { x: 670, w: 58, h: 108, landmark: null, roof: "flat" },
        { x: 736, w: 62, h: 86, landmark: null, roof: "flat" }
      ];

      this.stars = Array.from({ length: 58 }, (_, i) => ({
        x: ((i * 97) % (SKY_W - 20)) + 10,
        y: ((i * 43) % 108) + 8,
        r: i % 5 === 0 ? 1.7 : 1.1,
        phase: i * 0.7
      }));

      this.clouds = [
        { x: 90, y: 42, w: 120, h: 18, speed: 4.5 },
        { x: 420, y: 28, w: 155, h: 22, speed: 3.2 },
        { x: 710, y: 50, w: 110, h: 16, speed: 5.1 }
      ];

      this.raindrops = Array.from({ length: 85 }, () => ({
        x: Math.random() * SKY_W,
        y: Math.random() * SKY_H,
        speed: 170 + Math.random() * 140,
        len: 7 + Math.random() * 6
      }));

      this.steamPuffs = Array.from({ length: 7 }, (_, i) => ({
        phase: i * 0.9
      }));

      this.setupDPR();
    }

    setupDPR() {
      const dpr = Math.min(global.devicePixelRatio || 1, 2);
      this.skyCanvas.width = Math.round(SKY_W * dpr);
      this.skyCanvas.height = Math.round(SKY_H * dpr);
      this.skyCtx.setTransform(dpr, 0, 0, dpr, 0, 0);

      this.scopeCanvas.width = Math.round(SCOPE_W * dpr);
      this.scopeCanvas.height = Math.round(SCOPE_H * dpr);
      this.scopeCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }

    triggerCelebrate(landmark) {
      let cx = SKY_W * 0.5;
      let cy = SKY_H * 0.6;
      if (landmark === "lighthouse") {
        cx = 875;
        cy = 105;
      } else if (landmark === "bus") {
        cx = this.busX + 25;
        cy = SKY_H - 18;
      } else {
        const b = this.buildings.find((item) => item.landmark === landmark);
        if (b) {
          cx = b.x + b.w * 0.5;
          cy = SKY_H - b.h * 0.55;
        }
      }
      for (let i = 0; i < 18; i++) {
        this.motes.push({
          x: cx + (Math.random() - 0.5) * 34,
          y: cy + (Math.random() - 0.5) * 18,
          vx: (Math.random() - 0.5) * 20,
          vy: -22 - Math.random() * 32,
          life: 1,
          size: 1.8 + Math.random() * 2.4
        });
      }
    }

    drawSkyline(t, dt, state) {
      const ctx = this.skyCtx;
      const totalMain = (MR.CALLERS || []).length || 8;
      this.targetDawn = Math.min(1, state.comforted.size / totalMain);
      this.dawnProgress += (this.targetDawn - this.dawnProgress) * Math.min(1, dt * 2.2);
      const p = this.dawnProgress;

      // Sky gradient interpolation: midnight -> twilight -> rose dawn
      let topCol, midCol, botCol;
      if (p < 0.5) {
        const k = p * 2;
        topCol = lerpColor("#060b18", "#101936", k);
        midCol = lerpColor("#0e1730", "#22254b", k);
        botCol = lerpColor("#172447", "#3f3259", k);
      } else {
        const k = (p - 0.5) * 2;
        topCol = lerpColor("#101936", "#1f2e5a", k);
        midCol = lerpColor("#22254b", "#6e496d", k);
        botCol = lerpColor("#3f3259", "#f0a462", k);
      }

      const grad = ctx.createLinearGradient(0, 0, 0, SKY_H);
      grad.addColorStop(0, topCol);
      grad.addColorStop(0.58, midCol);
      grad.addColorStop(1, botCol);
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, SKY_W, SKY_H);

      // Stars
      const starVis = Math.max(0.15, 1 - p * 0.78);
      ctx.fillStyle = "#fff8e8";
      this.stars.forEach((s) => {
        const tw = 0.35 + 0.65 * Math.abs(Math.sin(t * 0.0018 + s.phase));
        ctx.globalAlpha = tw * starVis;
        ctx.beginPath();
        ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
        ctx.fill();
      });
      ctx.globalAlpha = 1;

      // Periodic shooting star
      if (t > this.nextShootAt && !this.shootingStar && p < 0.85) {
        this.shootingStar = {
          x: 160 + Math.random() * 580,
          y: 16 + Math.random() * 44,
          vx: 260,
          vy: 75,
          life: 1
        };
        this.nextShootAt = t + 9000 + Math.random() * 10000;
      }
      if (this.shootingStar) {
        const st = this.shootingStar;
        st.x += st.vx * dt;
        st.y += st.vy * dt;
        st.life -= dt * 1.4;
        if (st.life <= 0) {
          this.shootingStar = null;
        } else {
          ctx.save();
          ctx.strokeStyle = `rgba(255, 240, 200, ${st.life * 0.85})`;
          ctx.lineWidth = 1.6;
          ctx.beginPath();
          ctx.moveTo(st.x, st.y);
          ctx.lineTo(st.x - 36, st.y - 10);
          ctx.stroke();
          ctx.restore();
        }
      }

      // Crescent Moon
      const moonX = 760;
      const moonY = 44 + p * 18;
      ctx.save();
      const moonHalo = ctx.createRadialGradient(moonX, moonY, 6, moonX, moonY, 44);
      moonHalo.addColorStop(0, `rgba(253, 228, 175, ${0.28 * starVis})`);
      moonHalo.addColorStop(1, "rgba(253, 228, 175, 0)");
      ctx.fillStyle = moonHalo;
      ctx.beginPath();
      ctx.arc(moonX, moonY, 44, 0, Math.PI * 2);
      ctx.fill();

      ctx.globalAlpha = Math.max(0.25, starVis);
      ctx.fillStyle = "#fce7b8";
      ctx.beginPath();
      ctx.arc(moonX, moonY, 13, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = topCol;
      ctx.beginPath();
      ctx.arc(moonX + 5.5, moonY - 3, 11.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      // Soft drifting clouds
      ctx.fillStyle = `rgba(180, 195, 230, ${0.06 + p * 0.08})`;
      this.clouds.forEach((c) => {
        c.x += c.speed * dt;
        if (c.x - c.w > SKY_W) c.x = -c.w;
        ctx.beginPath();
        ctx.roundRect(c.x, c.y, c.w, c.h, 12);
        ctx.fill();
      });

      // Distant skyline silhouettes
      ctx.fillStyle = "rgba(8, 13, 28, 0.72)";
      this.farBuildings.forEach((fb) => {
        ctx.fillRect(fb.x, SKY_H - fb.h - 14, fb.w, fb.h + 14);
      });

      // Elevated viaduct + distant train (visible when train track is active)
      const trainVol = state.tracks.train && state.tracks.train.active ? state.tracks.train.volume : 0;
      if (trainVol > 0) {
        ctx.fillStyle = "rgba(12, 18, 34, 0.9)";
        ctx.fillRect(0, SKY_H - 54, 760, 4);
        this.trainX += (68 + trainVol * 35) * dt;
        if (this.trainX > 820) this.trainX = -170;
        ctx.fillStyle = "#172038";
        ctx.fillRect(this.trainX, SKY_H - 61, 130, 7);
        ctx.fillStyle = "rgba(253, 224, 152, 0.85)";
        for (let wx = 6; wx < 122; wx += 14) {
          ctx.fillRect(this.trainX + wx, SKY_H - 59, 8, 3);
        }
      }

      // Coastal horizon water on the right (below lighthouse)
      const waveVol = state.tracks.wave && state.tracks.wave.active ? state.tracks.wave.volume : 0;
      const seaGrad = ctx.createLinearGradient(790, SKY_H - 36, 790, SKY_H);
      seaGrad.addColorStop(0, "#0b152b");
      seaGrad.addColorStop(1, "#070c1a");
      ctx.fillStyle = seaGrad;
      ctx.fillRect(790, SKY_H - 36, SKY_W - 790, 36);

      // Shimmering ocean reflections
      const shimmerAlpha = 0.16 + waveVol * 0.35;
      ctx.strokeStyle = `rgba(244, 198, 126, ${shimmerAlpha})`;
      ctx.lineWidth = 1.2;
      for (let i = 0; i < 6; i++) {
        const sy = SKY_H - 30 + i * 5;
        const sw = 24 + Math.sin(t * 0.002 + i * 1.4) * 14;
        const sx = 855 + Math.cos(t * 0.0015 + i) * 12;
        ctx.beginPath();
        ctx.moveTo(sx - sw * 0.5, sy);
        ctx.lineTo(sx + sw * 0.5, sy);
        ctx.stroke();
      }

      // Lighthouse landmark (Cheng An)
      const lighthouseLit = state.litLandmarks.has("lighthouse");
      ctx.fillStyle = "#0a0f1f";
      // Cliff
      ctx.beginPath();
      ctx.moveTo(820, SKY_H - 32);
      ctx.lineTo(860, SKY_H - 62);
      ctx.lineTo(920, SKY_H - 60);
      ctx.lineTo(960, SKY_H - 32);
      ctx.closePath();
      ctx.fill();
      // Tower body
      ctx.fillStyle = "#161d30";
      ctx.beginPath();
      ctx.moveTo(873, SKY_H - 60);
      ctx.lineTo(877, SKY_H - 122);
      ctx.lineTo(889, SKY_H - 122);
      ctx.lineTo(893, SKY_H - 60);
      ctx.closePath();
      ctx.fill();
      // Lantern room
      ctx.fillStyle = lighthouseLit ? "#fde08d" : "#2f3a54";
      ctx.fillRect(877, SKY_H - 131, 12, 9);
      ctx.fillStyle = "#111726";
      ctx.beginPath();
      ctx.moveTo(875, SKY_H - 131);
      ctx.lineTo(883, SKY_H - 140);
      ctx.lineTo(891, SKY_H - 131);
      ctx.closePath();
      ctx.fill();

      // Rotating lighthouse beam
      if (lighthouseLit) {
        const sweep = Math.sin(t * 0.0014);
        ctx.save();
        const beamGrad = ctx.createLinearGradient(883, SKY_H - 127, 883 - 190 * (0.4 + 0.6 * Math.abs(sweep)), SKY_H - 135);
        beamGrad.addColorStop(0, "rgba(253, 224, 141, 0.52)");
        beamGrad.addColorStop(1, "rgba(253, 224, 141, 0)");
        ctx.fillStyle = beamGrad;
        ctx.beginPath();
        ctx.moveTo(883, SKY_H - 127);
        ctx.lineTo(883 - 175 * (sweep < 0 ? 1 : 0.3), SKY_H - 154);
        ctx.lineTo(883 - 175 * (sweep < 0 ? 1 : 0.3), SKY_H - 102);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      }

      // Foreground City Buildings
      this.buildings.forEach((b) => {
        const topY = SKY_H - b.h - 14;
        const isLit = b.landmark && state.litLandmarks.has(b.landmark);
        const isActive = state.activeLandmark && b.landmark === state.activeLandmark;

        ctx.fillStyle = "#0a0f1d";
        ctx.fillRect(b.x, topY, b.w, b.h + 14);
        ctx.strokeStyle = isActive
          ? "rgba(244, 178, 89, 0.45)"
          : "rgba(45, 60, 95, 0.35)";
        ctx.lineWidth = 1;
        ctx.strokeRect(b.x + 0.5, topY + 0.5, b.w - 1, b.h + 14);

        // Rooftop details
        if (b.roof === "antenna") {
          ctx.strokeStyle = "#2b3959";
          ctx.beginPath();
          ctx.moveTo(b.x + b.w * 0.5, topY);
          ctx.lineTo(b.x + b.w * 0.5, topY - 26);
          ctx.stroke();
          const blink = 0.4 + 0.6 * Math.abs(Math.sin(t * 0.004));
          ctx.fillStyle = `rgba(248, 113, 113, ${blink})`;
          ctx.beginPath();
          ctx.arc(b.x + b.w * 0.5, topY - 27, 2.3, 0, Math.PI * 2);
          ctx.fill();
        } else if (b.roof === "cross") {
          const crossColor = isLit ? "#fb7185" : "rgba(248, 113, 113, 0.35)";
          ctx.fillStyle = crossColor;
          ctx.fillRect(b.x + b.w * 0.5 - 2, topY - 12, 4, 10);
          ctx.fillRect(b.x + b.w * 0.5 - 5, topY - 9, 10, 4);
        } else if (b.roof === "watertower") {
          ctx.fillStyle = "#121a2d";
          ctx.fillRect(b.x + 14, topY - 12, 16, 10);
          ctx.fillRect(b.x + 17, topY - 2, 2, 4);
          ctx.fillRect(b.x + 25, topY - 2, 2, 4);
        } else if (b.roof === "chimney") {
          ctx.fillStyle = "#161d2f";
          ctx.fillRect(b.x + b.w - 18, topY - 11, 8, 11);
          if (isLit) {
            // Warm bakery chimney steam
            this.steamPuffs.forEach((sp) => {
              const prog = ((t * 0.00045 + sp.phase) % 1);
              const sx = b.x + b.w - 14 + Math.sin(prog * 5) * 6;
              const sy = topY - 14 - prog * 34;
              ctx.fillStyle = `rgba(255, 232, 200, ${(1 - prog) * 0.25})`;
              ctx.beginPath();
              ctx.arc(sx, sy, 3 + prog * 6, 0, Math.PI * 2);
              ctx.fill();
            });
          }
        }

        // Windows grid
        for (let wy = topY + 11; wy < SKY_H - 26; wy += 15) {
          for (let wx = b.x + 8; wx < b.x + b.w - 10; wx += 13) {
            const hash = (wx * 7 + wy * 13) % 11;
            if (isLit && hash < 7) {
              ctx.fillStyle = "#f5ba63";
              ctx.fillRect(wx, wy, 7, 9);
              // Subtle warm halo
              ctx.fillStyle = "rgba(245, 186, 99, 0.14)";
              ctx.fillRect(wx - 2, wy - 2, 11, 13);
            } else if (isActive && hash % 3 === 0) {
              ctx.fillStyle = "rgba(245, 186, 99, 0.45)";
              ctx.fillRect(wx, wy, 7, 9);
            } else if (hash === 0 || hash === 4) {
              ctx.fillStyle = "rgba(130, 155, 198, 0.16)";
              ctx.fillRect(wx, wy, 7, 9);
            }
          }
        }

        // Special ground-floor / balcony details
        if (b.landmark === "konbini") {
          ctx.fillStyle = isLit ? "#5eead4" : "rgba(94, 234, 212, 0.28)";
          ctx.fillRect(b.x + 4, SKY_H - 28, b.w - 8, 4);
          ctx.fillStyle = isLit ? "rgba(254, 240, 180, 0.85)" : "rgba(180, 210, 230, 0.18)";
          ctx.fillRect(b.x + 8, SKY_H - 24, b.w - 16, 10);
        } else if (b.landmark === "bakery" && isLit) {
          ctx.fillStyle = "rgba(244, 178, 89, 0.88)";
          ctx.fillRect(b.x + 8, SKY_H - 25, b.w - 16, 11);
        } else if (b.landmark === "balcony" && isLit) {
          // Tiny orange cat silhouette sitting in the warm balcony window!
          const catX = b.x + b.w - 22;
          const catY = SKY_H - 42;
          ctx.fillStyle = "#f97316";
          ctx.beginPath();
          ctx.arc(catX, catY, 3.2, 0, Math.PI * 2);
          ctx.fill();
        }
      });

      // Street road at bottom
      ctx.fillStyle = "#080c16";
      ctx.fillRect(0, SKY_H - 14, 792, 14);
      ctx.strokeStyle = "rgba(244, 178, 89, 0.22)";
      ctx.setLineDash([12, 14]);
      ctx.beginPath();
      ctx.moveTo(0, SKY_H - 7);
      ctx.lineTo(785, SKY_H - 7);
      ctx.stroke();
      ctx.setLineDash([]);

      // Night Bus 214 (Driver Lao Zhou)
      const busLit = state.litLandmarks.has("bus");
      this.busX += (busLit ? 26 : 14) * dt;
      if (this.busX > 760) this.busX = -65;
      const bx = this.busX;
      const by = SKY_H - 22;
      ctx.fillStyle = busLit ? "#2c3d5e" : "#182238";
      ctx.beginPath();
      ctx.roundRect(bx, by, 44, 13, 3);
      ctx.fill();
      ctx.fillStyle = busLit ? "#fde08d" : "rgba(253, 224, 141, 0.4)";
      ctx.fillRect(bx + 5, by + 3, 9, 4);
      ctx.fillRect(bx + 17, by + 3, 9, 4);
      ctx.fillRect(bx + 29, by + 3, 10, 4);
      // Headlight beam
      const headGrad = ctx.createLinearGradient(bx + 44, by + 9, bx + 84, by + 9);
      headGrad.addColorStop(0, busLit ? "rgba(253, 224, 141, 0.55)" : "rgba(253, 224, 141, 0.22)");
      headGrad.addColorStop(1, "rgba(253, 224, 141, 0)");
      ctx.fillStyle = headGrad;
      ctx.beginPath();
      ctx.moveTo(bx + 44, by + 7);
      ctx.lineTo(bx + 84, by + 2);
      ctx.lineTo(bx + 84, by + 15);
      ctx.lineTo(bx + 44, by + 11);
      ctx.closePath();
      ctx.fill();

      // Weather overlay: Rain
      const rainVol = state.tracks.rain && state.tracks.rain.active ? state.tracks.rain.volume : 0;
      const rainCount = rainVol > 0 ? Math.round(28 + rainVol * 57) : 14;
      const rainAlpha = rainVol > 0 ? 0.18 + rainVol * 0.34 : 0.1;
      ctx.strokeStyle = `rgba(186, 218, 255, ${rainAlpha})`;
      ctx.lineWidth = 1;
      for (let i = 0; i < rainCount; i++) {
        const r = this.raindrops[i];
        r.y += r.speed * dt * (rainVol > 0 ? 1.35 : 0.85);
        r.x -= r.speed * dt * 0.18;
        if (r.y > SKY_H) {
          r.y = -10;
          r.x = Math.random() * (SKY_W + 40);
        }
        ctx.beginPath();
        ctx.moveTo(r.x, r.y);
        ctx.lineTo(r.x - 2.4, r.y + r.len);
        ctx.stroke();
      }

      // Weather overlay: Fireplace warm vignette glow on glass
      const fireVol = state.tracks.fire && state.tracks.fire.active ? state.tracks.fire.volume : 0;
      if (fireVol > 0) {
        const flicker = 0.85 + 0.15 * Math.sin(t * 0.012);
        const fireGrad = ctx.createLinearGradient(0, SKY_H, 0, SKY_H - 70);
        fireGrad.addColorStop(0, `rgba(249, 115, 22, ${0.18 * fireVol * flicker})`);
        fireGrad.addColorStop(1, "rgba(249, 115, 22, 0)");
        ctx.fillStyle = fireGrad;
        ctx.fillRect(0, SKY_H - 70, SKY_W, 70);
      }

      // Celebration floating light motes
      for (let i = this.motes.length - 1; i >= 0; i--) {
        const m = this.motes[i];
        m.x += m.vx * dt;
        m.y += m.vy * dt;
        m.life -= dt * 0.65;
        if (m.life <= 0) {
          this.motes.splice(i, 1);
          continue;
        }
        ctx.fillStyle = `rgba(253, 224, 141, ${m.life})`;
        ctx.beginPath();
        ctx.arc(m.x, m.y, m.size, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    drawScope(t, strength, waveformData, isLocked) {
      const ctx = this.scopeCtx;
      ctx.fillStyle = "#06110d";
      ctx.fillRect(0, 0, SCOPE_W, SCOPE_H);

      // Subtle CRT phosphor grid
      ctx.strokeStyle = "rgba(74, 222, 128, 0.08)";
      ctx.lineWidth = 1;
      for (let gx = 42; gx < SCOPE_W; gx += 42) {
        ctx.beginPath();
        ctx.moveTo(gx, 0);
        ctx.lineTo(gx, SCOPE_H);
        ctx.stroke();
      }
      ctx.beginPath();
      ctx.moveTo(0, SCOPE_H / 2);
      ctx.lineTo(SCOPE_W, SCOPE_H / 2);
      ctx.stroke();

      // Main oscilloscope waveform
      const color = isLocked ? "#4ade80" : strength > 0.55 ? "#fbbf24" : "#f59e0b";
      ctx.save();
      ctx.strokeStyle = color;
      ctx.lineWidth = 2;
      ctx.shadowColor = color;
      ctx.shadowBlur = isLocked ? 10 : 5;
      ctx.beginPath();

      const mid = SCOPE_H / 2;
      const samples = 105;
      for (let i = 0; i <= samples; i++) {
        const x = (i / samples) * SCOPE_W;
        let audioAmp = 0;
        if (waveformData) {
          const idx = Math.floor((i / samples) * (waveformData.length - 1));
          audioAmp = ((waveformData[idx] - 128) / 128) * 28;
        }
        const carrier =
          Math.sin(i * 0.24 + t * 0.008) * 14 * strength +
          Math.sin(i * 0.11 - t * 0.004) * 6 * strength;
        const staticNoise = (Math.random() - 0.5) * 24 * (1 - strength * 0.88);
        const y = mid + carrier + audioAmp * 0.85 + staticNoise;
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.stroke();
      ctx.restore();

      // Subtle CRT scanline sheen
      ctx.fillStyle = "rgba(0, 0, 0, 0.14)";
      for (let sy = 0; sy < SCOPE_H; sy += 4) {
        ctx.fillRect(0, sy, SCOPE_W, 1);
      }
    }

    generatePostcardDataUrl(summary) {
      const c = document.createElement("canvas");
      c.width = 920;
      c.height = 520;
      const ctx = c.getContext("2d");

      // Background
      const bg = ctx.createLinearGradient(0, 0, 0, 520);
      bg.addColorStop(0, "#121a35");
      bg.addColorStop(0.55, "#422d4f");
      bg.addColorStop(1, "#1a1412");
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, 920, 520);

      // Copy current skyline canvas into top frame
      ctx.save();
      ctx.beginPath();
      ctx.roundRect(36, 36, 848, 210, 14);
      ctx.clip();
      ctx.drawImage(this.skyCanvas, 36, 36, 848, 210);
      ctx.restore();
      ctx.strokeStyle = "rgba(244, 178, 89, 0.55)";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.roundRect(36, 36, 848, 210, 14);
      ctx.stroke();

      // Typography
      ctx.fillStyle = "#f4b259";
      ctx.font = "bold 30px -apple-system, BlinkMacSystemFont, 'PingFang SC', sans-serif";
      ctx.fillText("深夜调频电台 · 破晓纪念明信片", 40, 298);

      ctx.fillStyle = "#cbd5e1";
      ctx.font = "16px -apple-system, BlinkMacSystemFont, 'PingFang SC', sans-serif";
      ctx.fillText(
        `FM 88.0 — 108.0 MHz · ${summary.dateStr} · 破晓时刻 ${summary.clockStr}`,
        40,
        328
      );

      // Stats boxes
      const cards = [
        { label: "点亮城市灯火", val: `${summary.litCount} / ${summary.totalCount} 扇窗` },
        { label: "氛围深度共鸣", val: `${summary.resonanceCount} 次共鸣` },
        { label: "捕获隐藏电波", val: `${summary.secretsCount} / ${summary.totalSecrets} 段` }
      ];
      cards.forEach((item, idx) => {
        const bx = 40 + idx * 286;
        const by = 354;
        ctx.fillStyle = "rgba(255, 255, 255, 0.06)";
        ctx.beginPath();
        ctx.roundRect(bx, by, 266, 84, 12);
        ctx.fill();
        ctx.strokeStyle = "rgba(244, 178, 89, 0.25)";
        ctx.lineWidth = 1;
        ctx.stroke();

        ctx.fillStyle = "#94a3b8";
        ctx.font = "13px -apple-system, BlinkMacSystemFont, 'PingFang SC', sans-serif";
        ctx.fillText(item.label, bx + 18, by + 30);

        ctx.fillStyle = "#fde2b5";
        ctx.font = "bold 22px -apple-system, BlinkMacSystemFont, 'PingFang SC', sans-serif";
        ctx.fillText(item.val, bx + 18, by + 63);
      });

      ctx.fillStyle = "#e2e8f0";
      ctx.font = "italic 16px -apple-system, BlinkMacSystemFont, 'PingFang SC', sans-serif";
      ctx.fillText(
        "“谢谢你在漫长黑夜里守着麦克风，让每一个孤单的电波都听见了温柔的回响。”",
        40,
        482
      );

      return c.toDataURL("image/png");
    }
  }

  MR.Visuals = RadioVisuals;
})(window);
