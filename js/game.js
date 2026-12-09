(function (global) {
  "use strict";

  const MR = global.MidnightRadio;
  if (!MR) return;

  const CALLERS = MR.CALLERS || [];
  const SECRETS = MR.SECRETS || [];
  const TRACKS = MR.TRACKS || [];
  const PRESETS = MR.PRESETS || [];

  const STORE_KEY_V2 = "midnight_radio_save_v2";
  const STORE_KEY_V1 = "midnight_radio_save_v1";
  const MIN_FREQ = 88.0;
  const MAX_FREQ = 108.0;

  // DOM refs
  const skyCanvas = document.getElementById("skyCanvas");
  const scopeCanvas = document.getElementById("scopeCanvas");
  const dawnStage = document.getElementById("dawnStage");
  const nightClock = document.getElementById("nightClock");
  const litCount = document.getElementById("litCount");
  const resCount = document.getElementById("resCount");
  const btnSleepTimer = document.getElementById("btnSleepTimer");
  const sleepLabel = document.getElementById("sleepLabel");

  const btnScan = document.getElementById("btnScan");
  const btnEmptyScan = document.getElementById("btnEmptyScan");
  const btnLog = document.getElementById("btnLog");
  const btnAudio = document.getElementById("btnAudio");
  const masterVol = document.getElementById("masterVol");

  const lockBadge = document.getElementById("lockBadge");
  const freqVal = document.getElementById("freqVal");
  const sigPct = document.getElementById("sigPct");
  const sigLeds = Array.from(document.querySelectorAll("#sigLeds span"));

  const dialScale = document.getElementById("dialScale");
  const dialPins = document.getElementById("dialPins");
  const dialNeedle = document.getElementById("dialNeedle");
  const freqSlider = document.getElementById("freqSlider");
  const btnStepDown = document.getElementById("btnStepDown");
  const btnStepUp = document.getElementById("btnStepUp");
  const tunerKnob = document.getElementById("tunerKnob");
  const radarHint = document.getElementById("radarHint");

  const presetBar = document.getElementById("presetBar");
  const tracksGrid = document.getElementById("tracksGrid");

  const callerEmpty = document.getElementById("callerEmpty");
  const callerLive = document.getElementById("callerLive");
  const liveBadge = document.getElementById("liveBadge");
  const callerName = document.getElementById("callerName");
  const callerLoc = document.getElementById("callerLoc");
  const callerMood = document.getElementById("callerMood");
  const callerFreq = document.getElementById("callerFreq");
  const vibeBar = document.getElementById("vibeBar");
  const vibeTracks = document.getElementById("vibeTracks");
  const vibeStatus = document.getElementById("vibeStatus");
  const storyBox = document.getElementById("storyBox");
  const callerStory = document.getElementById("callerStory");
  const callerScene = document.getElementById("callerScene");
  const replyBox = document.getElementById("replyBox");
  const replyOptions = document.getElementById("replyOptions");
  const callerFeedback = document.getElementById("callerFeedback");
  const resonanceFeedback = document.getElementById("resonanceFeedback");
  const nextActionRow = document.getElementById("nextActionRow");
  const btnNextCaller = document.getElementById("btnNextCaller");
  const btnOpenPostcard = document.getElementById("btnOpenPostcard");

  const logModal = document.getElementById("logModal");
  const btnCloseLog = document.getElementById("btnCloseLog");
  const tabBtns = Array.from(document.querySelectorAll(".tab-btn"));
  const tabRecords = document.getElementById("tabRecords");
  const tabPostcard = document.getElementById("tabPostcard");
  const logList = document.getElementById("logList");
  const postcardDesc = document.getElementById("postcardDesc");
  const postcardImg = document.getElementById("postcardImg");
  const btnDownloadPostcard = document.getElementById("btnDownloadPostcard");
  const btnResetNight = document.getElementById("btnResetNight");
  const resetConfirmBox = document.getElementById("resetConfirmBox");
  const btnConfirmReset = document.getElementById("btnConfirmReset");
  const btnCancelReset = document.getElementById("btnCancelReset");
  const toastEl = document.getElementById("toast");

  // Core subsystems
  const audio = new MR.AudioEngine();
  const visuals = new MR.Visuals(skyCanvas, scopeCanvas);

  // State
  let currentFreq = 90.0;
  let currentStrength = 0.05;
  let activeStation = null; // caller or secret
  let activeIsSecret = false;
  let comforted = new Set();
  let resonated = new Set();
  let discovered = new Set();
  let secretsFound = new Set();
  let logs = [];

  let scanTimer = null;
  let typewriterTimer = null;
  let typewriterFullText = "";
  let toastTimer = null;

  // Sleep timer state
  const SLEEP_STEPS = [0, 15, 30, 60];
  let sleepStepIdx = 0;
  let sleepEndAt = 0;
  let sleepInterval = null;

  const trackCardEls = {};

  function showToast(msg, ms) {
    toastEl.textContent = msg;
    toastEl.classList.remove("hidden");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      toastEl.classList.add("hidden");
    }, ms || 2600);
  }

  function getClockString() {
    // 00:30 AM -> 05:30 AM across 8 callers
    const totalMinutes = 30 + Math.round((comforted.size / CALLERS.length) * 300);
    const hrs = Math.floor(totalMinutes / 60);
    const mins = totalMinutes % 60;
    return `${String(hrs).padStart(2, "0")}:${String(mins).padStart(2, "0")} AM`;
  }

  function getDawnStageLabel() {
    const p = comforted.size / CALLERS.length;
    if (p === 0) return "午夜微雨";
    if (p < 0.35) return "凌晨深处";
    if (p < 0.7) return "星垂夜阑";
    if (p < 1) return "拂晓前夕";
    return "破晓微光";
  }

  function updateHud() {
    litCount.textContent = `${comforted.size} / ${CALLERS.length}`;
    resCount.textContent = String(resonated.size);
    nightClock.textContent = getClockString();
    dawnStage.textContent = getDawnStageLabel();
  }

  function saveState() {
    try {
      const payload = {
        freq: currentFreq,
        comforted: Array.from(comforted),
        resonated: Array.from(resonated),
        discovered: Array.from(discovered),
        secretsFound: Array.from(secretsFound),
        logs,
        masterVolume: audio.masterVolume,
        tracks: audio.getTrackState()
      };
      localStorage.setItem(STORE_KEY_V2, JSON.stringify(payload));
    } catch (e) {}
  }

  function loadState() {
    try {
      let raw = localStorage.getItem(STORE_KEY_V2);
      if (raw) {
        const p = JSON.parse(raw);
        if (p && typeof p === "object") {
          if (typeof p.freq === "number" && p.freq >= MIN_FREQ && p.freq <= MAX_FREQ) {
            currentFreq = +p.freq.toFixed(1);
          }
          if (Array.isArray(p.comforted)) comforted = new Set(p.comforted);
          if (Array.isArray(p.resonated)) resonated = new Set(p.resonated);
          if (Array.isArray(p.discovered)) discovered = new Set(p.discovered);
          if (Array.isArray(p.secretsFound)) secretsFound = new Set(p.secretsFound);
          if (Array.isArray(p.logs)) logs = p.logs;
          if (typeof p.masterVolume === "number") {
            audio.setMasterVolume(p.masterVolume);
            masterVol.value = String(Math.round(p.masterVolume * 100));
          }
          if (p.tracks && typeof p.tracks === "object") {
            Object.keys(p.tracks).forEach((id) => {
              const t = p.tracks[id];
              if (t) audio.setTrack(id, !!t.active, typeof t.volume === "number" ? t.volume : 0.6);
            });
          }
        }
      } else {
        // Migrate gracefully from v1 save if present
        const v1Raw = localStorage.getItem(STORE_KEY_V1);
        if (v1Raw) {
          const v1 = JSON.parse(v1Raw);
          if (v1 && typeof v1 === "object") {
            if (typeof v1.freq === "number" && v1.freq >= MIN_FREQ && v1.freq <= MAX_FREQ) {
              currentFreq = +v1.freq.toFixed(1);
            }
            if (Array.isArray(v1.comforted)) {
              comforted = new Set(v1.comforted);
              v1.comforted.forEach((id) => discovered.add(id));
            }
            if (Array.isArray(v1.logs)) logs = v1.logs;
          }
        }
      }
    } catch (e) {}
    updateHud();
  }

  // ===== Build Mixer UI =====
  function buildMixerUI() {
    presetBar.innerHTML = "";
    PRESETS.forEach((pr) => {
      const btn = document.createElement("button");
      btn.className = "preset-chip";
      btn.textContent = pr.name;
      btn.addEventListener("click", () => applyPreset(pr));
      presetBar.appendChild(btn);
    });
    const clearBtn = document.createElement("button");
    clearBtn.className = "preset-chip";
    clearBtn.textContent = "清空配乐";
    clearBtn.addEventListener("click", () => {
      TRACKS.forEach((t) => audio.setTrack(t.id, false));
      syncMixerUI();
      updateResonanceStatus();
      saveState();
    });
    presetBar.appendChild(clearBtn);

    tracksGrid.innerHTML = "";
    TRACKS.forEach((t) => {
      const card = document.createElement("div");
      card.className = "track-card";
      card.dataset.track = t.id;

      const topBtn = document.createElement("button");
      topBtn.className = "track-top";
      topBtn.title = t.desc;
      topBtn.innerHTML = `<span>${t.icon} ${t.name}</span><span class="track-badge hidden">偏爱</span>`;

      const volSlider = document.createElement("input");
      volSlider.type = "range";
      volSlider.className = "track-vol";
      volSlider.min = "5";
      volSlider.max = "100";
      volSlider.value = String(Math.round(t.defaultVol * 100));
      volSlider.setAttribute("aria-label", `${t.name}音量`);

      topBtn.addEventListener("click", () => {
        ensureAudioEnabled();
        const cur = audio.trackState[t.id];
        audio.setTrack(t.id, !cur.active);
        syncMixerUI();
        updateResonanceStatus();
        saveState();
      });

      volSlider.addEventListener("input", () => {
        ensureAudioEnabled();
        const v = Number(volSlider.value) / 100;
        audio.setTrack(t.id, true, v);
        syncMixerUI();
        updateResonanceStatus();
        saveState();
      });

      card.appendChild(topBtn);
      card.appendChild(volSlider);
      tracksGrid.appendChild(card);
      trackCardEls[t.id] = {
        card,
        volSlider,
        badge: topBtn.querySelector(".track-badge")
      };
    });
  }

  function applyPreset(preset) {
    ensureAudioEnabled();
    TRACKS.forEach((t) => {
      if (preset.tracks[t.id] !== undefined) {
        audio.setTrack(t.id, true, preset.tracks[t.id]);
      } else {
        audio.setTrack(t.id, false);
      }
    });
    syncMixerUI();
    updateResonanceStatus();
    saveState();
    showToast(`已切换氛围组合「${preset.name}」`);
  }

  function syncMixerUI() {
    const preferred =
      activeStation && !activeIsSecret && !comforted.has(activeStation.id)
        ? activeStation.preferredTracks || []
        : [];
    TRACKS.forEach((t) => {
      const st = audio.trackState[t.id];
      const ui = trackCardEls[t.id];
      if (!ui) return;
      ui.card.classList.toggle("active", !!st.active);
      ui.volSlider.value = String(Math.round(st.volume * 100));
      const isRec = preferred.includes(t.id);
      ui.card.classList.toggle("recommended", isRec);
      ui.badge.classList.toggle("hidden", !isRec);
    });
  }

  function ensureAudioEnabled() {
    if (!audio.enabled) {
      const ok = audio.setEnabled(true);
      if (ok) {
        btnAudio.textContent = "🔊 已开声";
        audio.updateTunerSignal(currentStrength, getNearestStation().dist);
      }
    }
  }

  // ===== Dial & Signal Logic =====
  function getAvailableStations() {
    const list = CALLERS.map((c) => ({ station: c, isSecret: false }));
    SECRETS.forEach((s) => {
      if (comforted.size >= s.unlockAt || secretsFound.has(s.id)) {
        list.push({ station: s, isSecret: true });
      }
    });
    return list;
  }

  function getNearestStation() {
    const all = getAvailableStations();
    let best = null;
    let bestDist = 999;
    let bestSecret = false;
    for (const item of all) {
      const d = Math.abs(item.station.freq - currentFreq);
      if (d < bestDist) {
        bestDist = d;
        best = item.station;
        bestSecret = item.isSecret;
      }
    }
    return { station: best, dist: bestDist, isSecret: bestSecret };
  }

  function renderDialPins() {
    dialPins.innerHTML = "";
    const all = getAvailableStations();
    all.forEach(({ station, isSecret }) => {
      const isLit = !isSecret && comforted.has(station.id);
      const isFound = isSecret ? secretsFound.has(station.id) : discovered.has(station.id);
      if (!isLit && !isFound) return;

      const pct = ((station.freq - MIN_FREQ) / (MAX_FREQ - MIN_FREQ)) * 100;
      const pin = document.createElement("button");
      pin.className = "dial-pin " + (isSecret ? "secret" : isLit ? "lit" : "discovered");
      pin.style.left = pct + "%";
      pin.title = `${station.freq.toFixed(1)} MHz · ${station.name}`;
      pin.addEventListener("click", (e) => {
        e.stopPropagation();
        stopScan();
        setFreq(station.freq);
      });
      dialPins.appendChild(pin);
    });
  }

  function updateRadarHint() {
    if (activeStation) {
      radarHint.textContent = activeIsSecret
        ? `已捕获隐藏频段 · ${activeStation.freq.toFixed(1)} MHz`
        : `信号已锁定 · 正在收听 ${activeStation.name}`;
      return;
    }
    const unlit = CALLERS.filter((c) => !comforted.has(c.id));
    if (unlit.length === 0) {
      radarHint.textContent = "✨ 今夜 8 扇城市灯火已全部点亮！试着探索 88.6 / 107.8 MHz 的隐藏电波";
      return;
    }
    let nearestUnlit = unlit[0];
    let minDiff = Math.abs(unlit[0].freq - currentFreq);
    for (const c of unlit) {
      const d = Math.abs(c.freq - currentFreq);
      if (d < minDiff) {
        minDiff = d;
        nearestUnlit = c;
      }
    }
    if (minDiff <= 0.8) {
      radarHint.textContent = "附近有清晰人声波动，轻轻微调即可接通…";
    } else if (nearestUnlit.freq > currentFreq) {
      radarHint.textContent = "感应到微弱电波在更高频段浮动 →";
    } else {
      radarHint.textContent = "← 感应到微弱电波在更低频段浮动";
    }
  }

  function updateSignal(playLockSound) {
    const nearest = getNearestStation();
    const strength = Math.max(0.05, Math.min(1, 1 - nearest.dist / 1.45));
    currentStrength = strength;

    const pct = Math.round(strength * 100);
    sigPct.textContent = pct + "%";
    const litLeds = Math.round(strength * sigLeds.length);
    sigLeds.forEach((led, idx) => {
      const on = idx < litLeds;
      led.classList.toggle("on", on);
      led.classList.toggle("strong", on && strength > 0.78);
    });

    audio.updateTunerSignal(strength, nearest.dist);

    if (nearest.station && nearest.dist <= 0.25) {
      if (activeStation !== nearest.station) {
        activeStation = nearest.station;
        activeIsSecret = nearest.isSecret;
        if (activeIsSecret) {
          secretsFound.add(activeStation.id);
        } else {
          discovered.add(activeStation.id);
        }
        renderDialPins();
        if (playLockSound) audio.playSignalLock();
        renderActiveStation();
        saveState();
      }
      lockBadge.textContent = activeIsSecret ? "SECRET" : "ON AIR";
      lockBadge.className = "lock-badge " + (activeIsSecret ? "secret" : "locked");
    } else {
      if (activeStation !== null) {
        activeStation = null;
        activeIsSecret = false;
        clearInterval(typewriterTimer);
        callerLive.classList.add("hidden");
        callerEmpty.classList.remove("hidden");
        syncMixerUI();
      }
      lockBadge.textContent = strength > 0.55 ? "TUNING" : "STATIC";
      lockBadge.className = "lock-badge";
    }
    updateRadarHint();
  }

  function isCurrentCallerResonant() {
    if (!activeStation || activeIsSecret) return false;
    const prefs = activeStation.preferredTracks || [];
    return prefs.some((id) => audio.trackState[id] && audio.trackState[id].active);
  }

  function updateResonanceStatus() {
    if (!activeStation || activeIsSecret) return;
    const matched = isCurrentCallerResonant();
    vibeStatus.textContent = matched ? "✨ 已匹配，将触发深度共鸣" : "打开对应配乐可触发共鸣";
    vibeStatus.classList.toggle("matched", matched);
  }

  function startTypewriter(text, sceneText) {
    clearInterval(typewriterTimer);
    typewriterFullText = `“${text}”`;
    callerStory.textContent = "";
    callerScene.textContent = sceneText || "";
    callerScene.classList.add("hidden");

    let idx = 0;
    typewriterTimer = setInterval(() => {
      idx += 2;
      if (idx >= typewriterFullText.length) {
        callerStory.textContent = typewriterFullText;
        clearInterval(typewriterTimer);
        if (sceneText) callerScene.classList.remove("hidden");
      } else {
        callerStory.textContent = typewriterFullText.slice(0, idx);
      }
    }, 26);
  }

  storyBox.addEventListener("click", () => {
    if (typewriterFullText) {
      clearInterval(typewriterTimer);
      callerStory.textContent = typewriterFullText;
      if (callerScene.textContent) callerScene.classList.remove("hidden");
    }
  });

  function renderActiveStation() {
    callerEmpty.classList.add("hidden");
    callerLive.classList.remove("hidden");
    callerFeedback.classList.add("hidden");
    resonanceFeedback.classList.add("hidden");
    nextActionRow.classList.add("hidden");
    replyOptions.innerHTML = "";

    if (activeIsSecret) {
      const s = activeStation;
      liveBadge.textContent = s.badge || "SECRET";
      liveBadge.className = "live-dot secret";
      callerName.textContent = s.name;
      callerLoc.textContent = "隐藏频段";
      callerMood.textContent = "特别收录";
      callerFreq.textContent = s.freq.toFixed(1) + " MHz";
      vibeBar.classList.add("hidden");
      replyBox.classList.add("hidden");
      startTypewriter(s.story, "");
      callerFeedback.textContent = s.note;
      callerFeedback.classList.remove("hidden");
      syncMixerUI();
      return;
    }

    const c = activeStation;
    liveBadge.textContent = "ON AIR";
    liveBadge.className = "live-dot";
    callerName.textContent = c.name;
    callerLoc.textContent = c.location;
    callerMood.textContent = c.mood;
    callerFreq.textContent = c.freq.toFixed(1) + " MHz";
    vibeBar.classList.remove("hidden");
    vibeTracks.textContent = c.preferredHint;
    updateResonanceStatus();
    syncMixerUI();

    if (comforted.has(c.id)) {
      replyBox.classList.add("hidden");
      callerStory.textContent = `“${c.story}”`;
      callerScene.textContent = c.followUpPrompt;
      callerScene.classList.remove("hidden");
      const entry = logs.find((l) => l.id === c.id);
      callerFeedback.textContent = (entry ? entry.thanks : c.replies[0].response) + "（已点亮一扇窗 ✨）";
      callerFeedback.classList.remove("hidden");
      if (resonated.has(c.id)) {
        resonanceFeedback.textContent = c.resonanceBonus;
        resonanceFeedback.classList.remove("hidden");
      }
      showNextActions();
      return;
    }

    replyBox.classList.remove("hidden");
    startTypewriter(c.story, c.followUpPrompt);

    c.replies.forEach((rep) => {
      const btn = document.createElement("button");
      btn.className = "reply-btn";
      btn.innerHTML = `<span class="reply-tag">🎙️ ${rep.tag}</span><span></span>`;
      btn.querySelector("span:last-child").textContent = rep.text;
      btn.addEventListener("click", () => handleReply(c, rep));
      replyOptions.appendChild(btn);
    });
  }

  function handleReply(caller, rep) {
    ensureAudioEnabled();
    clearInterval(typewriterTimer);
    callerStory.textContent = `“${caller.story}”`;
    callerScene.classList.remove("hidden");

    const wasAllLit = comforted.size === CALLERS.length;
    const isResonant = isCurrentCallerResonant();

    comforted.add(caller.id);
    if (isResonant) resonated.add(caller.id);

    logs = logs.filter((l) => l.id !== caller.id);
    logs.push({
      id: caller.id,
      name: caller.name,
      freq: caller.freq,
      reply: rep.text,
      thanks: rep.response,
      resonant: isResonant,
      resonanceBonus: isResonant ? caller.resonanceBonus : ""
    });

    updateHud();
    renderDialPins();
    syncMixerUI();
    saveState();

    visuals.triggerCelebrate(caller.landmark);
    const nowAllLit = comforted.size === CALLERS.length;
    if (nowAllLit && !wasAllLit) {
      audio.playDawnChime();
      showToast("🌅 天边泛起鱼肚白！已解锁破晓纪念明信片", 4200);
    } else {
      audio.playWindowLit(isResonant);
      if (comforted.size === 4 && !secretsFound.has("secret_letter")) {
        showToast("📡 107.8 MHz 附近似乎浮现了一段神秘回信…", 3800);
      }
    }

    replyBox.classList.add("hidden");
    callerFeedback.textContent =
      rep.response +
      (nowAllLit
        ? "\n\n🌅 东方的天际线亮了起来，今夜所有失眠的灵魂都安然入睡。谢谢你的温暖陪伴！"
        : "");
    callerFeedback.classList.remove("hidden");

    if (isResonant) {
      resonanceFeedback.textContent = caller.resonanceBonus;
      resonanceFeedback.classList.remove("hidden");
    }
    showNextActions();
  }

  function showNextActions() {
    nextActionRow.classList.remove("hidden");
    const hasMore = comforted.size < CALLERS.length;
    btnNextCaller.classList.toggle("hidden", !hasMore);
    btnOpenPostcard.classList.toggle("hidden", comforted.size < 1);
  }

  // ===== Frequency Control =====
  function setFreq(val, options) {
    const opts = options || {};
    const clamped = Math.max(MIN_FREQ, Math.min(MAX_FREQ, +Number(val).toFixed(1)));
    const changed = clamped !== currentFreq;
    currentFreq = clamped;

    freqSlider.value = currentFreq.toFixed(1);
    freqVal.textContent = currentFreq.toFixed(1);
    const pct = ((currentFreq - MIN_FREQ) / (MAX_FREQ - MIN_FREQ)) * 100;
    dialNeedle.style.left = pct + "%";

    const angle = (currentFreq - MIN_FREQ) * 36;
    tunerKnob.style.transform = `rotate(${angle}deg)`;
    tunerKnob.setAttribute("aria-valuenow", currentFreq.toFixed(1));

    if (changed && !opts.silent) {
      audio.playTuneTick();
    }
    updateSignal(!opts.silent);
    if (changed && !opts.skipSave) saveState();
  }

  // Auto-Scan to next unlit caller
  function stopScan() {
    if (scanTimer) {
      clearInterval(scanTimer);
      scanTimer = null;
      btnScan.classList.remove("scanning");
      btnScan.textContent = "📡 搜台";
    }
  }

  function startScan() {
    if (scanTimer) {
      stopScan();
      return;
    }
    ensureAudioEnabled();
    const unlit = CALLERS.filter((c) => !comforted.has(c.id));
    let targets = unlit;
    if (targets.length === 0) {
      // If all main callers lit, scan to unfound secret or next caller
      const unfoundSecrets = SECRETS.filter(
        (s) => comforted.size >= s.unlockAt && !secretsFound.has(s.id)
      );
      targets = unfoundSecrets.length > 0 ? unfoundSecrets : CALLERS;
    }
    // Pick nearest target above currentFreq, or wrap to lowest
    const sorted = [...targets].sort((a, b) => a.freq - b.freq);
    const target = sorted.find((t) => t.freq > currentFreq + 0.3) || sorted[0];
    if (!target) return;

    btnScan.classList.add("scanning");
    btnScan.textContent = "⏹ 停止";

    scanTimer = setInterval(() => {
      const diff = target.freq - currentFreq;
      if (Math.abs(diff) <= 0.12) {
        setFreq(target.freq);
        stopScan();
        return;
      }
      const step = diff > 0 ? 0.1 : -0.1;
      setFreq(currentFreq + step, { skipSave: true });
    }, 28);
  }

  // ===== Sleep Timer =====
  function updateSleepDisplay() {
    if (!sleepEndAt) {
      sleepLabel.textContent = "定时";
      btnSleepTimer.classList.remove("active");
      return;
    }
    const leftMs = Math.max(0, sleepEndAt - Date.now());
    const mins = Math.floor(leftMs / 60000);
    const secs = Math.floor((leftMs % 60000) / 1000);
    sleepLabel.textContent = `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
    btnSleepTimer.classList.add("active");
  }

  btnSleepTimer.addEventListener("click", () => {
    sleepStepIdx = (sleepStepIdx + 1) % SLEEP_STEPS.length;
    const mins = SLEEP_STEPS[sleepStepIdx];
    clearInterval(sleepInterval);
    if (mins === 0) {
      sleepEndAt = 0;
      updateSleepDisplay();
      showToast("已关闭睡眠定时");
      return;
    }
    ensureAudioEnabled();
    sleepEndAt = Date.now() + mins * 60 * 1000;
    updateSleepDisplay();
    showToast(`🌙 睡眠定时已设为 ${mins} 分钟，结束前将轻柔淡出`);
    sleepInterval = setInterval(() => {
      const left = sleepEndAt - Date.now();
      if (left <= 0) {
        clearInterval(sleepInterval);
        sleepEndAt = 0;
        sleepStepIdx = 0;
        updateSleepDisplay();
        audio.fadeOutAndStop(8);
        btnAudio.textContent = "开启声音";
        showToast("🌙 晚安，电台已轻柔淡出");
      } else {
        updateSleepDisplay();
      }
    }, 1000);
  });

  // ===== Event Bindings =====
  freqSlider.addEventListener("input", () => {
    stopScan();
    setFreq(freqSlider.value);
  });
  btnStepDown.addEventListener("click", () => {
    stopScan();
    setFreq(currentFreq - 0.1);
  });
  btnStepUp.addEventListener("click", () => {
    stopScan();
    setFreq(currentFreq + 0.1);
  });

  // Click / drag on glass dial scale
  function freqFromDialEvent(e) {
    const rect = dialScale.getBoundingClientRect();
    const ratio = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
    return MIN_FREQ + ratio * (MAX_FREQ - MIN_FREQ);
  }
  let dialDragging = false;
  dialScale.addEventListener("pointerdown", (e) => {
    if (e.target.classList.contains("dial-pin")) return;
    stopScan();
    dialDragging = true;
    dialScale.setPointerCapture(e.pointerId);
    setFreq(freqFromDialEvent(e));
  });
  dialScale.addEventListener("pointermove", (e) => {
    if (!dialDragging) return;
    setFreq(freqFromDialEvent(e), { skipSave: true });
  });
  dialScale.addEventListener("pointerup", () => {
    if (dialDragging) {
      dialDragging = false;
      saveState();
    }
  });

  // Tactile rotary knob drag
  let knobDragging = false;
  let knobStartX = 0;
  let knobStartY = 0;
  let knobStartFreq = 90.0;
  tunerKnob.addEventListener("pointerdown", (e) => {
    stopScan();
    knobDragging = true;
    knobStartX = e.clientX;
    knobStartY = e.clientY;
    knobStartFreq = currentFreq;
    tunerKnob.setPointerCapture(e.pointerId);
  });
  tunerKnob.addEventListener("pointermove", (e) => {
    if (!knobDragging) return;
    const delta = (e.clientX - knobStartX) - (e.clientY - knobStartY);
    setFreq(knobStartFreq + delta * 0.035, { skipSave: true });
  });
  tunerKnob.addEventListener("pointerup", () => {
    if (knobDragging) {
      knobDragging = false;
      saveState();
    }
  });

  // Wheel tuning
  global.addEventListener(
    "wheel",
    (e) => {
      if (!logModal.classList.contains("hidden")) return;
      stopScan();
      setFreq(currentFreq + (e.deltaY > 0 ? 0.1 : -0.1));
    },
    { passive: true }
  );

  // Keyboard shortcuts
  global.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && !logModal.classList.contains("hidden")) {
      logModal.classList.add("hidden");
      return;
    }
    if (!logModal.classList.contains("hidden")) return;
    if (e.target.tagName === "INPUT" && e.target !== freqSlider) return;

    const step = e.shiftKey ? 0.5 : 0.1;
    if (e.key === "ArrowLeft" && e.target !== freqSlider) {
      e.preventDefault();
      stopScan();
      setFreq(currentFreq - step);
    } else if (e.key === "ArrowRight" && e.target !== freqSlider) {
      e.preventDefault();
      stopScan();
      setFreq(currentFreq + step);
    } else if (e.key === "s" || e.key === "S") {
      startScan();
    } else if (e.key === "l" || e.key === "L") {
      openModal("records");
    } else if (e.code === "Space" && e.target.tagName !== "BUTTON") {
      e.preventDefault();
      toggleAudio();
    }
  });

  function toggleAudio() {
    const next = !audio.enabled;
    const ok = audio.setEnabled(next);
    btnAudio.textContent = ok ? "🔊 已开声" : "开启声音";
    if (ok) {
      audio.updateTunerSignal(currentStrength, getNearestStation().dist);
    }
  }

  btnAudio.addEventListener("click", toggleAudio);
  masterVol.addEventListener("input", () => {
    audio.setMasterVolume(Number(masterVol.value) / 100);
    saveState();
  });

  btnScan.addEventListener("click", startScan);
  btnEmptyScan.addEventListener("click", startScan);
  btnNextCaller.addEventListener("click", startScan);
  btnOpenPostcard.addEventListener("click", () => openModal("postcard"));

  // ===== Log & Postcard Modal =====
  function renderLogList() {
    logList.innerHTML = "";
    if (logs.length === 0 && secretsFound.size === 0) {
      const p = document.createElement("p");
      p.style.cssText = "color:#98a3b8;font-size:13px;line-height:1.7;";
      p.textContent =
        "今晚还没有接通并回应任何来电。点击顶部「📡 搜台」或慢慢转动旋钮，在 88.0 ~ 108.0 MHz 之间寻找微弱电波吧。";
      logList.appendChild(p);
      return;
    }

    logs.forEach((l) => {
      const div = document.createElement("div");
      div.className = "log-item";
      div.innerHTML = `
        <div class="log-item-head">
          <strong></strong>
          <button class="log-freq-btn" title="跳转至该频段"></button>
        </div>
        <div class="log-reply"></div>
        <div class="log-thanks"></div>
      `;
      div.querySelector("strong").textContent = l.name;
      const fBtn = div.querySelector(".log-freq-btn");
      fBtn.textContent = `${Number(l.freq).toFixed(1)} MHz →`;
      fBtn.addEventListener("click", () => {
        logModal.classList.add("hidden");
        stopScan();
        setFreq(l.freq);
      });
      div.querySelector(".log-reply").textContent = `你的寄语：${l.reply}`;
      div.querySelector(".log-thanks").textContent = l.thanks;
      if (l.resonant && l.resonanceBonus) {
        const res = document.createElement("div");
        res.className = "log-res";
        res.textContent = l.resonanceBonus;
        div.appendChild(res);
      }
      logList.appendChild(div);
    });

    secretsFound.forEach((sid) => {
      const sec = SECRETS.find((s) => s.id === sid);
      if (!sec) return;
      const div = document.createElement("div");
      div.className = "log-item";
      div.innerHTML = `
        <div class="log-item-head">
          <strong></strong>
          <button class="log-freq-btn"></button>
        </div>
        <div class="log-thanks"></div>
      `;
      div.querySelector("strong").textContent = `📡 ${sec.name}`;
      const fBtn = div.querySelector(".log-freq-btn");
      fBtn.textContent = `${sec.freq.toFixed(1)} MHz →`;
      fBtn.addEventListener("click", () => {
        logModal.classList.add("hidden");
        stopScan();
        setFreq(sec.freq);
      });
      div.querySelector(".log-thanks").textContent = sec.note;
      logList.appendChild(div);
    });
  }

  function refreshPostcardPreview() {
    const now = new Date();
    const dateStr = `${now.getFullYear()}.${String(now.getMonth() + 1).padStart(2, "0")}.${String(now.getDate()).padStart(2, "0")}`;
    const dataUrl = visuals.generatePostcardDataUrl({
      dateStr,
      clockStr: getClockString(),
      litCount: comforted.size,
      totalCount: CALLERS.length,
      resonanceCount: resonated.size,
      secretsCount: secretsFound.size,
      totalSecrets: SECRETS.length
    });
    postcardImg.src = dataUrl;
    postcardDesc.textContent =
      comforted.size === CALLERS.length
        ? "🌅 恭喜你陪伴整座城市走过黑夜！以下是为你定制的破晓纪念明信片："
        : `目前已点亮 ${comforted.size} / ${CALLERS.length} 扇窗，随时可以保存当前进度的夜景明信片：`;
  }

  function switchModalTab(tabName) {
    tabBtns.forEach((b) => b.classList.toggle("active", b.dataset.tab === tabName));
    tabRecords.classList.toggle("hidden", tabName !== "records");
    tabPostcard.classList.toggle("hidden", tabName !== "postcard");
    if (tabName === "postcard") {
      resetConfirmBox.classList.add("hidden");
      refreshPostcardPreview();
    }
  }

  function openModal(tabName) {
    renderLogList();
    switchModalTab(tabName || "records");
    logModal.classList.remove("hidden");
  }

  btnLog.addEventListener("click", () => openModal("records"));
  btnCloseLog.addEventListener("click", () => logModal.classList.add("hidden"));
  logModal.addEventListener("click", (e) => {
    if (e.target === logModal) logModal.classList.add("hidden");
  });
  tabBtns.forEach((b) => b.addEventListener("click", () => switchModalTab(b.dataset.tab)));

  btnDownloadPostcard.addEventListener("click", () => {
    refreshPostcardPreview();
    const a = document.createElement("a");
    a.href = postcardImg.src;
    a.download = `midnight-radio-postcard-${Date.now()}.png`;
    a.click();
    showToast("🌅 破晓纪念明信片已开始下载");
  });

  btnResetNight.addEventListener("click", () => {
    resetConfirmBox.classList.remove("hidden");
  });
  btnCancelReset.addEventListener("click", () => {
    resetConfirmBox.classList.add("hidden");
  });
  btnConfirmReset.addEventListener("click", () => {
    comforted.clear();
    resonated.clear();
    discovered.clear();
    secretsFound.clear();
    logs = [];
    activeStation = null;
    activeIsSecret = false;
    resetConfirmBox.classList.add("hidden");
    logModal.classList.add("hidden");
    updateHud();
    renderDialPins();
    setFreq(90.0, { silent: true });
    saveState();
    showToast("🌙 已重置今夜电台，时间回到 00:30 AM");
  });

  // ===== Main Animation Loop =====
  let lastT = performance.now();
  function animate(t) {
    const dt = Math.min(0.05, (t - lastT) / 1000);
    lastT = t;

    const litLandmarks = new Set();
    CALLERS.forEach((c) => {
      if (comforted.has(c.id)) litLandmarks.add(c.landmark);
    });

    visuals.drawSkyline(t, dt, {
      comforted,
      litLandmarks,
      activeLandmark: activeStation && !activeIsSecret ? activeStation.landmark : null,
      tracks: audio.trackState
    });

    const wf = audio.getWaveformData();
    visuals.drawScope(t, currentStrength, wf, activeStation !== null);
    requestAnimationFrame(animate);
  }

  global.addEventListener("resize", () => visuals.setupDPR());

  // Boot
  buildMixerUI();
  loadState();
  syncMixerUI();
  renderDialPins();
  setFreq(currentFreq, { silent: true, skipSave: true });
  requestAnimationFrame(animate);
})(window);
