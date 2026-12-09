(function () {
  "use strict";

  const skyCanvas = document.getElementById("skyCanvas");
  const skyCtx = skyCanvas.getContext("2d");
  const scopeCanvas = document.getElementById("scopeCanvas");
  const scopeCtx = scopeCanvas.getContext("2d");

  const SKY_W = 900, SKY_H = 190;
  const SCOPE_W = 380, SCOPE_H = 76;

  function setupDPR() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    skyCanvas.width = Math.round(SKY_W * dpr);
    skyCanvas.height = Math.round(SKY_H * dpr);
    skyCtx.setTransform(dpr, 0, 0, dpr, 0, 0);

    scopeCanvas.width = Math.round(SCOPE_W * dpr);
    scopeCanvas.height = Math.round(SCOPE_H * dpr);
    scopeCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }
  setupDPR();
  window.addEventListener("resize", setupDPR);

  const freqSlider = document.getElementById("freqSlider");
  const freqVal = document.getElementById("freqVal");
  const sigFill = document.getElementById("sigFill");
  const litCount = document.getElementById("litCount");
  const nightClock = document.getElementById("nightClock");
  const callerEmpty = document.getElementById("callerEmpty");
  const callerLive = document.getElementById("callerLive");
  const callerName = document.getElementById("callerName");
  const callerFreq = document.getElementById("callerFreq");
  const callerStory = document.getElementById("callerStory");
  const replyOptions = document.getElementById("replyOptions");
  const callerFeedback = document.getElementById("callerFeedback");
  const btnAudio = document.getElementById("btnAudio");
  const btnLog = document.getElementById("btnLog");
  const logModal = document.getElementById("logModal");
  const btnCloseLog = document.getElementById("btnCloseLog");
  const logList = document.getElementById("logList");

  const CALLERS = [
    {
      id: "driver",
      freq: 91.4,
      name: "末班 214 路公交司机 · 老周",
      story: "刚跑完今晚最后一趟夜班，车厢里空荡荡的，雨刷器一左一右像在数秒。不知道后排那位总坐到终点站的姑娘今天是不是终于搬完家了。",
      replies: [
        "辛苦了老周，城市最后一盏移动的灯是你点亮的，开慢一点，平安到站。",
        "给你配一段细雨和暖夜和弦，今晚把方向盘交完，好好喝碗热汤吧。"
      ],
      thanks: "老周笑了笑：“听你这么说，浑身都暖和了。明晚见，主播。”"
    },
    {
      id: "student",
      freq: 94.8,
      name: "便利店窗边复习的女孩 · 小禾",
      story: "关东煮的热气把玻璃熏得雾蒙蒙的。模拟卷又错了两道大题，突然好害怕自己努力这么久还是考不上。",
      replies: [
        "能在凌晨一点还守在台灯下的人，本身就已经比想象中勇敢很多了。",
        "歇五分钟吧小禾，听听窗外的声音，把错题留给清醒的明天。"
      ],
      thanks: "电话那头传来合上笔帽的轻响：“嗯，我喝口热豆浆，再把这页看完就回去睡！”"
    },
    {
      id: "lighthouse",
      freq: 98.2,
      name: "东岬气象站夜班观测员 · 程安",
      story: "海风拍着铁窗，风速 6 级。整座山头只有雷达在转，偶尔会觉得自己和整座城市隔着一整片黑漆漆的海。",
      replies: [
        "你并不孤单，这束电波正越过海面，替城市里的每个人向你道晚安。",
        "替我们看看今晚有没有星星吧，等天亮风停了，早班船就会靠岸。"
      ],
      thanks: "程安轻声道：“刚刚云缝里漏出一颗很亮的星，谢谢你陪我值这段夜班。”"
    },
    {
      id: "painter",
      freq: 101.6,
      name: "寻找橘猫的插画师 · 阿宁",
      story: "家里那只叫“阿橘”的胖猫下午溜出门到现在还没回，我在小区转了三圈，只听见便利店门口有猫叫，跑过去却不见了。",
      replies: [
        "阿橘那么机灵，说不定正躲在某个暖和的屋檐下避雨，很快就会循着你的声音回家。",
        "我帮你把寻猫启事放进今夜电波里，让沿路的夜归人都替你留意一只胖橘猫。"
      ],
      thanks: "阿宁惊喜地压低声音：“等等！阳台纱窗响了——它自己叼着一片落叶回来了！”"
    },
    {
      id: "baker",
      freq: 104.5,
      name: "深夜烘焙师 · 林叔",
      story: "凌晨三点半，第一炉黄油可颂刚出炉。整条街都在睡觉，只有面团在烤箱里安静地膨胀，香味散在风里没人闻到。",
      replies: [
        "你烤出来的香气会悄悄钻进整条街清晨的梦里，唤醒大家美好的一天。",
        "帮我留一只刚出炉的羊角包吧，天一亮我就去当第一个客人！"
      ],
      thanks: "林叔爽朗地笑出声：“一言为定！给你留最酥脆的那一只！”"
    },
    {
      id: "elder",
      freq: 107.1,
      name: "刚搬进新公寓的退休教师 · 沈奶奶",
      story: "老房子拆迁后搬进电梯楼，太安静了反而睡不着。打开旧收音机，没想到深夜里真的还有人在温柔地说话。",
      replies: [
        "新家的第一晚总要慢慢熟悉，今晚就让电台的微光陪您一起入睡吧。",
        "旧时光不会丢的，它只是换了一扇更明亮的窗户陪着您。"
      ],
      thanks: "沈奶奶语气温柔下来：“真好听，我感觉眼皮终于沉了，晚安呀孩子。”"
    }
  ];

  const STORE_KEY = "midnight_radio_save_v1";
  let currentFreq = 90.0;
  let currentStrength = 0.05;
  let activeCaller = null;
  let comforted = new Set();
  let logs = [];

  function saveState() {
    try {
      localStorage.setItem(STORE_KEY, JSON.stringify({
        freq: currentFreq,
        comforted: Array.from(comforted),
        logs
      }));
    } catch (e) {}
  }

  function updateClockAndCount() {
    litCount.textContent = `${comforted.size} / ${CALLERS.length}`;
    const hrs = Math.floor(comforted.size * 0.75);
    const mins = comforted.size % 2 === 0 ? "30" : "05";
    nightClock.textContent = `0${hrs}:${mins} AM`;
  }

  function loadState() {
    try {
      const raw = localStorage.getItem(STORE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed === "object") {
          if (typeof parsed.freq === "number" && parsed.freq >= 88 && parsed.freq <= 108) {
            currentFreq = parsed.freq;
          }
          if (Array.isArray(parsed.comforted)) comforted = new Set(parsed.comforted);
          if (Array.isArray(parsed.logs)) logs = parsed.logs;
        }
      }
    } catch (e) {}
    freqSlider.value = currentFreq.toFixed(1);
    freqVal.textContent = currentFreq.toFixed(1);
    updateClockAndCount();
  }

  // Web Audio procedural synth
  let audioCtx = null;
  let audioOn = false;
  let staticGain = null;
  let trackNodes = {};

  function createNoiseBuffer(ctx) {
    const buf = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    return buf;
  }

  function initAudio() {
    if (audioCtx) return;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    audioCtx = new AC();
    const noiseBuf = createNoiseBuffer(audioCtx);

    const src = audioCtx.createBufferSource();
    src.buffer = noiseBuf;
    src.loop = true;
    const bp = audioCtx.createBiquadFilter();
    bp.type = "bandpass";
    bp.frequency.value = 1400;
    staticGain = audioCtx.createGain();
    staticGain.gain.value = 0;
    src.connect(bp);
    bp.connect(staticGain);
    staticGain.connect(audioCtx.destination);
    src.start();

    const makeFilteredNoise = (type, freq, q, gainAmt) => {
      const s = audioCtx.createBufferSource();
      s.buffer = noiseBuf;
      s.loop = true;
      const f = audioCtx.createBiquadFilter();
      f.type = type;
      f.frequency.value = freq;
      f.Q.value = q;
      const g = audioCtx.createGain();
      g.gain.value = 0;
      s.connect(f);
      f.connect(g);
      g.connect(audioCtx.destination);
      s.start();
      return { gain: g, target: gainAmt, active: false };
    };

    trackNodes.rain = makeFilteredNoise("highpass", 1800, 0.7, 0.045);
    trackNodes.fire = makeFilteredNoise("bandpass", 320, 1.8, 0.07);
    trackNodes.wave = makeFilteredNoise("lowpass", 420, 0.9, 0.08);

    const chordGain = audioCtx.createGain();
    chordGain.gain.value = 0;
    const lp = audioCtx.createBiquadFilter();
    lp.type = "lowpass";
    lp.frequency.value = 620;
    [220, 277.18, 329.63, 415.3].forEach((hz) => {
      const osc = audioCtx.createOscillator();
      osc.type = "triangle";
      osc.frequency.value = hz;
      osc.connect(lp);
      osc.start();
    });
    lp.connect(chordGain);
    chordGain.connect(audioCtx.destination);
    trackNodes.chord = { gain: chordGain, target: 0.028, active: false };
  }

  function updateSignal() {
    let best = null;
    let bestDist = 999;
    for (const c of CALLERS) {
      const d = Math.abs(c.freq - currentFreq);
      if (d < bestDist) {
        bestDist = d;
        best = c;
      }
    }
    const strength = Math.max(0.05, Math.min(1, 1 - bestDist / 1.4));
    currentStrength = strength;
    sigFill.style.width = Math.round(strength * 100) + "%";

    if (staticGain && audioOn && audioCtx) {
      staticGain.gain.setTargetAtTime(0.065 * (1 - strength * 0.88), audioCtx.currentTime, 0.06);
    }

    if (best && bestDist <= 0.25) {
      if (activeCaller !== best) {
        activeCaller = best;
        renderCaller(best);
      }
    } else if (activeCaller !== null) {
      activeCaller = null;
      callerLive.classList.add("hidden");
      callerEmpty.classList.remove("hidden");
    }
    return strength;
  }

  function renderCaller(c) {
    callerEmpty.classList.add("hidden");
    callerLive.classList.remove("hidden");
    callerName.textContent = c.name;
    callerFreq.textContent = c.freq.toFixed(1) + " MHz";
    callerStory.textContent = `“${c.story}”`;
    replyOptions.innerHTML = "";
    callerFeedback.classList.add("hidden");

    if (comforted.has(c.id)) {
      callerFeedback.textContent = c.thanks + "（已点亮一扇窗 ✨）";
      callerFeedback.classList.remove("hidden");
      return;
    }

    c.replies.forEach((rep) => {
      const btn = document.createElement("button");
      btn.className = "reply-btn";
      btn.textContent = "🎙️ " + rep;
      btn.addEventListener("click", () => {
        comforted.add(c.id);
        logs.push({ name: c.name, freq: c.freq, reply: rep, thanks: c.thanks });
        updateClockAndCount();
        saveState();
        replyOptions.innerHTML = "";
        callerFeedback.textContent = c.thanks + (comforted.size === CALLERS.length ? "\n\n🌅 天边泛起鱼肚白，今晚所有失眠的灵魂都安然入睡了。感谢你的深夜陪伴！" : "");
        callerFeedback.classList.remove("hidden");
      });
      replyOptions.appendChild(btn);
    });
  }

  const buildings = Array.from({ length: 18 }, (_, i) => ({
    x: i * 52,
    w: 44 + (i % 3) * 8,
    h: 60 + ((i * 37) % 85)
  }));
  const raindrops = Array.from({ length: 55 }, () => ({
    x: Math.random() * SKY_W,
    y: Math.random() * SKY_H,
    s: 120 + Math.random() * 110
  }));

  function drawSkyline(t) {
    const progress = comforted.size / CALLERS.length;
    const grad = skyCtx.createLinearGradient(0, 0, 0, SKY_H);
    if (progress >= 1) {
      grad.addColorStop(0, "#1d2b53");
      grad.addColorStop(0.65, "#6b496e");
      grad.addColorStop(1, "#f2a663");
    } else {
      grad.addColorStop(0, "#080d1c");
      grad.addColorStop(1, "#16203d");
    }
    skyCtx.fillStyle = grad;
    skyCtx.fillRect(0, 0, SKY_W, SKY_H);

    skyCtx.fillStyle = "rgba(255,255,255,0.55)";
    for (let i = 0; i < 36; i++) {
      const sx = (i * 89) % 880 + 10;
      const sy = (i * 41) % 80 + 10;
      const tw = 0.4 + 0.6 * Math.abs(Math.sin(t * 0.002 + i));
      skyCtx.globalAlpha = tw * (1 - progress * 0.6);
      skyCtx.fillRect(sx, sy, 2, 2);
    }
    skyCtx.globalAlpha = 1;

    buildings.forEach((b, idx) => {
      skyCtx.fillStyle = "#0a0e1a";
      skyCtx.fillRect(b.x, SKY_H - b.h, b.w, b.h);
      const isLitBuilding = idx % 3 === 1 && Math.floor(idx / 3) < comforted.size;
      for (let wy = SKY_H - b.h + 10; wy < 176; wy += 16) {
        for (let wx = b.x + 8; wx < b.x + b.w - 10; wx += 12) {
          if (isLitBuilding) {
            skyCtx.fillStyle = "#f4b259";
            skyCtx.fillRect(wx, wy, 6, 8);
          } else if ((wx + wy) % 5 === 0) {
            skyCtx.fillStyle = "rgba(120, 140, 180, 0.16)";
            skyCtx.fillRect(wx, wy, 6, 8);
          }
        }
      }
    });

    skyCtx.strokeStyle = "rgba(180, 210, 255, 0.22)";
    skyCtx.lineWidth = 1;
    raindrops.forEach((r) => {
      r.y = (r.y + r.s * 0.016) % SKY_H;
      skyCtx.beginPath();
      skyCtx.moveTo(r.x, r.y);
      skyCtx.lineTo(r.x - 2, r.y + 8);
      skyCtx.stroke();
    });
  }

  function drawScope(t, strength) {
    scopeCtx.fillStyle = "#07120e";
    scopeCtx.fillRect(0, 0, SCOPE_W, SCOPE_H);
    scopeCtx.strokeStyle = strength > 0.8 ? "#4ade80" : "#f4b259";
    scopeCtx.lineWidth = 2;
    scopeCtx.beginPath();
    for (let x = 0; x < SCOPE_W; x += 3) {
      const clean = Math.sin(x * 0.06 + t * 0.008) * 18 * strength;
      const noise = (Math.random() - 0.5) * 28 * (1 - strength * 0.85);
      const y = 38 + clean + noise;
      if (x === 0) scopeCtx.moveTo(x, y);
      else scopeCtx.lineTo(x, y);
    }
    scopeCtx.stroke();
  }

  function animate(t) {
    drawSkyline(t);
    drawScope(t, currentStrength);
    requestAnimationFrame(animate);
  }

  function setFreq(val) {
    currentFreq = Math.max(88.0, Math.min(108.0, +Number(val).toFixed(1)));
    freqSlider.value = currentFreq.toFixed(1);
    freqVal.textContent = currentFreq.toFixed(1);
    updateSignal();
    saveState();
  }

  freqSlider.addEventListener("input", () => setFreq(freqSlider.value));

  window.addEventListener("wheel", (e) => {
    if (logModal.classList.contains("hidden")) {
      setFreq(currentFreq + (e.deltaY > 0 ? 0.1 : -0.1));
    }
  }, { passive: true });

  window.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && !logModal.classList.contains("hidden")) {
      logModal.classList.add("hidden");
      return;
    }
    if (e.target === freqSlider) return;
    if (e.key === "ArrowLeft") setFreq(currentFreq - 0.1);
    else if (e.key === "ArrowRight") setFreq(currentFreq + 0.1);
  });

  btnAudio.addEventListener("click", () => {
    initAudio();
    if (!audioCtx) return;
    if (audioCtx.state === "suspended") audioCtx.resume();
    audioOn = !audioOn;
    if (!audioOn) {
      staticGain.gain.setTargetAtTime(0, audioCtx.currentTime, 0.05);
      Object.values(trackNodes).forEach((n) => n.gain.setTargetAtTime(0, audioCtx.currentTime, 0.05));
      btnAudio.textContent = "开启电台声音";
    } else {
      Object.values(trackNodes).forEach((n) => {
        if (n.active) n.gain.setTargetAtTime(n.target, audioCtx.currentTime, 0.1);
      });
      updateSignal();
      btnAudio.textContent = "🔊 电台已开声";
    }
  });

  document.querySelectorAll(".track-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      initAudio();
      if (!audioCtx) return;
      if (audioCtx.state === "suspended") audioCtx.resume();
      if (!audioOn) {
        audioOn = true;
        btnAudio.textContent = "🔊 电台已开声";
        updateSignal();
      }
      const key = btn.dataset.track;
      const node = trackNodes[key];
      node.active = !node.active;
      btn.classList.toggle("active", node.active);
      node.gain.setTargetAtTime(node.active ? node.target : 0, audioCtx.currentTime, 0.12);
    });
  });

  btnLog.addEventListener("click", () => {
    logList.innerHTML = "";
    if (logs.length === 0) {
      const p = document.createElement("p");
      p.style.cssText = "color:#9aa3b8;font-size:13px;";
      p.textContent = "今晚还没有接通并回应任何来电。试着在 91.4 / 94.8 / 98.2 / 101.6 / 104.5 / 107.1 MHz 附近慢慢寻找信号吧（也可用键盘 ← / → 微调）。";
      logList.appendChild(p);
    } else {
      logs.forEach((l) => {
        const div = document.createElement("div");
        div.className = "log-item";
        div.innerHTML = `<strong></strong><br/><span></span><br/><em></em>`;
        div.querySelector("strong").textContent = `${l.name} (${Number(l.freq).toFixed(1)} MHz)`;
        div.querySelector("span").textContent = `你的寄语：${l.reply}`;
        div.querySelector("em").textContent = l.thanks;
        logList.appendChild(div);
      });
    }
    logModal.classList.remove("hidden");
  });
  btnCloseLog.addEventListener("click", () => logModal.classList.add("hidden"));
  logModal.addEventListener("click", (e) => {
    if (e.target === logModal) logModal.classList.add("hidden");
  });

  loadState();
  updateSignal();
  requestAnimationFrame(animate);
})();
