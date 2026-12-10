(function (global) {
  "use strict";

  const MR = (global.MidnightRadio = global.MidnightRadio || {});

  function createPinkNoiseBuffer(ctx, seconds) {
    const length = Math.floor(ctx.sampleRate * seconds);
    const buf = ctx.createBuffer(1, length, ctx.sampleRate);
    const out = buf.getChannelData(0);
    let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
    for (let i = 0; i < length; i++) {
      const white = Math.random() * 2 - 1;
      b0 = 0.99886 * b0 + white * 0.0555179;
      b1 = 0.99332 * b1 + white * 0.0750759;
      b2 = 0.96900 * b2 + white * 0.1538520;
      b3 = 0.86650 * b3 + white * 0.3104856;
      b4 = 0.55000 * b4 + white * 0.5329522;
      b5 = -0.7616 * b5 - white * 0.0168980;
      out[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * 0.045;
      b6 = white * 0.115926;
    }
    return buf;
  }

  function createBrownNoiseBuffer(ctx, seconds) {
    const length = Math.floor(ctx.sampleRate * seconds);
    const buf = ctx.createBuffer(1, length, ctx.sampleRate);
    const out = buf.getChannelData(0);
    let last = 0;
    for (let i = 0; i < length; i++) {
      const white = Math.random() * 2 - 1;
      last = (last + 0.02 * white) / 1.02;
      out[i] = last * 2.6;
    }
    return buf;
  }

  function createWhiteNoiseBuffer(ctx, seconds) {
    const length = Math.floor(ctx.sampleRate * seconds);
    const buf = ctx.createBuffer(1, length, ctx.sampleRate);
    const out = buf.getChannelData(0);
    for (let i = 0; i < length; i++) {
      out[i] = Math.random() * 2 - 1;
    }
    return buf;
  }

  const CHORD_PROGRESSION = [
    [220.0, 277.18, 329.63, 415.30, 493.88],
    [185.0, 220.00, 277.18, 329.63, 415.30],
    [146.83, 220.00, 277.18, 329.63, 369.99],
    [164.81, 207.65, 246.94, 329.63, 369.99]
  ];

  class RadioAudioEngine {
    constructor() {
      this.ctx = null;
      this.enabled = false;
      this.masterVolume = 0.8;
      this.masterGain = null;
      this.compressor = null;
      this.analyser = null;
      this.waveformData = null;
      this.freqData = null;

      this.staticGain = null;
      this.staticFilter = null;
      this.carrierOsc = null;
      this.carrierGain = null;

      this.tracks = {};
      this.trackState = {};
      (MR.TRACKS || []).forEach((t) => {
        this.trackState[t.id] = { active: false, volume: t.defaultVol };
      });

      // Vinyl record deck state
      this.recordId = (MR.RECORDS && MR.RECORDS[0] && MR.RECORDS[0].id) || "lofi-rain";
      this.recordPlaying = false;
      this.recordVolume = 0.55;
      this.recordStep = 0;
      this.recordTimer = null;
      this.recordBus = null;

      this.chordIndex = 0;
      this.chordOscs = [];
      this.intervals = [];
      this.lastTickTime = 0;
    }

    init() {
      if (this.ctx) return true;
      const AC = global.AudioContext || global.webkitAudioContext;
      if (!AC) return false;
      try {
        this.ctx = new AC();
      } catch (e) {
        return false;
      }

      const ctx = this.ctx;
      this.compressor = ctx.createDynamicsCompressor();
      this.compressor.threshold.value = -16;
      this.compressor.knee.value = 18;
      this.compressor.ratio.value = 4;

      this.masterGain = ctx.createGain();
      this.masterGain.gain.value = 0;

      this.analyser = ctx.createAnalyser();
      this.analyser.fftSize = 256;
      this.analyser.smoothingTimeConstant = 0.8;
      this.waveformData = new Uint8Array(this.analyser.fftSize);
      this.freqData = new Uint8Array(this.analyser.frequencyBinCount);

      this.compressor.connect(this.masterGain);
      this.masterGain.connect(this.analyser);
      this.analyser.connect(ctx.destination);

      // Record deck warm lowpass bus
      const recordFilter = ctx.createBiquadFilter();
      recordFilter.type = "lowpass";
      recordFilter.frequency.value = 2100;
      this.recordBus = ctx.createGain();
      this.recordBus.gain.value = this.recordVolume * 0.55;
      recordFilter.connect(this.recordBus);
      this.recordBus.connect(this.compressor);
      this.recordInput = recordFilter;

      const pinkBuf = createPinkNoiseBuffer(ctx, 4);
      const brownBuf = createBrownNoiseBuffer(ctx, 4);
      const whiteBuf = createWhiteNoiseBuffer(ctx, 3);

      // Radio static + heterodyne carrier
      const staticSrc = ctx.createBufferSource();
      staticSrc.buffer = whiteBuf;
      staticSrc.loop = true;
      this.staticFilter = ctx.createBiquadFilter();
      this.staticFilter.type = "bandpass";
      this.staticFilter.frequency.value = 1350;
      this.staticFilter.Q.value = 0.9;
      this.staticGain = ctx.createGain();
      this.staticGain.gain.value = 0;
      staticSrc.connect(this.staticFilter);
      this.staticFilter.connect(this.staticGain);
      this.staticGain.connect(this.compressor);
      staticSrc.start();

      this.carrierOsc = ctx.createOscillator();
      this.carrierOsc.type = "sine";
      this.carrierOsc.frequency.value = 980;
      this.carrierGain = ctx.createGain();
      this.carrierGain.gain.value = 0;
      this.carrierOsc.connect(this.carrierGain);
      this.carrierGain.connect(this.compressor);
      this.carrierOsc.start();

      // 1. Rain
      const rainSrc = ctx.createBufferSource();
      rainSrc.buffer = pinkBuf;
      rainSrc.loop = true;
      const rainHp = ctx.createBiquadFilter();
      rainHp.type = "highpass";
      rainHp.frequency.value = 1100;
      const rainLp = ctx.createBiquadFilter();
      rainLp.type = "lowpass";
      rainLp.frequency.value = 5200;
      const rainGain = ctx.createGain();
      rainGain.gain.value = 0;
      rainSrc.connect(rainHp);
      rainHp.connect(rainLp);
      rainLp.connect(rainGain);
      rainGain.connect(this.compressor);
      rainSrc.start();
      this.tracks.rain = { gain: rainGain, maxGain: 0.24 };

      // 2. Fire
      const fireSrc = ctx.createBufferSource();
      fireSrc.buffer = brownBuf;
      fireSrc.loop = true;
      const fireBp = ctx.createBiquadFilter();
      fireBp.type = "bandpass";
      fireBp.frequency.value = 260;
      fireBp.Q.value = 0.9;
      const fireGain = ctx.createGain();
      fireGain.gain.value = 0;
      fireSrc.connect(fireBp);
      fireBp.connect(fireGain);
      fireGain.connect(this.compressor);
      fireSrc.start();
      this.tracks.fire = { gain: fireGain, maxGain: 0.28 };

      // 3. Wave
      const waveSrc = ctx.createBufferSource();
      waveSrc.buffer = brownBuf;
      waveSrc.loop = true;
      const waveLp = ctx.createBiquadFilter();
      waveLp.type = "lowpass";
      waveLp.frequency.value = 340;
      waveLp.Q.value = 0.7;
      const waveSwellGain = ctx.createGain();
      waveSwellGain.gain.value = 0.6;
      const waveLfo = ctx.createOscillator();
      waveLfo.type = "sine";
      waveLfo.frequency.value = 0.11;
      const waveLfoAmp = ctx.createGain();
      waveLfoAmp.gain.value = 0.35;
      waveLfo.connect(waveLfoAmp);
      waveLfoAmp.connect(waveSwellGain.gain);
      const waveFilterLfoAmp = ctx.createGain();
      waveFilterLfoAmp.gain.value = 210;
      waveLfo.connect(waveFilterLfoAmp);
      waveFilterLfoAmp.connect(waveLp.frequency);
      waveLfo.start();
      const waveGain = ctx.createGain();
      waveGain.gain.value = 0;
      waveSrc.connect(waveLp);
      waveLp.connect(waveSwellGain);
      waveSwellGain.connect(waveGain);
      waveGain.connect(this.compressor);
      waveSrc.start();
      this.tracks.wave = { gain: waveGain, maxGain: 0.34 };

      // 4. Warm Chord Pad
      const chordLp = ctx.createBiquadFilter();
      chordLp.type = "lowpass";
      chordLp.frequency.value = 680;
      const chordTrem = ctx.createGain();
      chordTrem.gain.value = 0.85;
      const tremLfo = ctx.createOscillator();
      tremLfo.frequency.value = 0.35;
      const tremAmp = ctx.createGain();
      tremAmp.gain.value = 0.12;
      tremLfo.connect(tremAmp);
      tremAmp.connect(chordTrem.gain);
      tremLfo.start();
      const chordGain = ctx.createGain();
      chordGain.gain.value = 0;

      this.chordOscs = CHORD_PROGRESSION[0].map((hz, idx) => {
        const osc = ctx.createOscillator();
        osc.type = idx % 2 === 0 ? "triangle" : "sine";
        osc.frequency.value = hz;
        osc.detune.value = (idx - 2) * 3.5;
        const g = ctx.createGain();
        g.gain.value = idx === 0 ? 0.28 : 0.16;
        osc.connect(g);
        g.connect(chordLp);
        osc.start();
        return osc;
      });
      chordLp.connect(chordTrem);
      chordTrem.connect(chordGain);
      chordGain.connect(this.compressor);
      this.tracks.chord = { gain: chordGain, maxGain: 0.21 };

      // 5. Vinyl
      const vinylSrc = ctx.createBufferSource();
      vinylSrc.buffer = pinkBuf;
      vinylSrc.loop = true;
      const vinylBp = ctx.createBiquadFilter();
      vinylBp.type = "bandpass";
      vinylBp.frequency.value = 2600;
      vinylBp.Q.value = 0.7;
      const vinylGain = ctx.createGain();
      vinylGain.gain.value = 0;
      vinylSrc.connect(vinylBp);
      vinylBp.connect(vinylGain);
      vinylGain.connect(this.compressor);
      vinylSrc.start();
      this.tracks.vinyl = { gain: vinylGain, maxGain: 0.11 };

      // 6. Train
      const trainSrc = ctx.createBufferSource();
      trainSrc.buffer = brownBuf;
      trainSrc.loop = true;
      const trainLp = ctx.createBiquadFilter();
      trainLp.type = "lowpass";
      trainLp.frequency.value = 185;
      const trainGain = ctx.createGain();
      trainGain.gain.value = 0;
      trainSrc.connect(trainLp);
      trainLp.connect(trainGain);
      trainGain.connect(this.compressor);
      trainSrc.start();
      this.tracks.train = { gain: trainGain, maxGain: 0.24 };

      this._startProceduralLoops();
      if (this.recordPlaying) this._restartRecordScheduler();
      return true;
    }

    _startProceduralLoops() {
      this.intervals.push(
        setInterval(() => {
          if (!this.ctx || !this.enabled || !this.trackState.chord.active) return;
          this.chordIndex = (this.chordIndex + 1) % CHORD_PROGRESSION.length;
          const chord = CHORD_PROGRESSION[this.chordIndex];
          const now = this.ctx.currentTime;
          this.chordOscs.forEach((osc, i) => {
            osc.frequency.setTargetAtTime(chord[i], now, 0.45);
          });
        }, 7500)
      );

      this.intervals.push(
        setInterval(() => {
          if (!this.ctx || !this.enabled) return;
          if (this.trackState.fire.active && Math.random() < 0.55) {
            this._triggerPop(
              1400 + Math.random() * 2400,
              0.015 + Math.random() * 0.03 * this.trackState.fire.volume,
              0.014
            );
          }
          if (this.trackState.vinyl.active && Math.random() < 0.35) {
            this._triggerPop(
              3200 + Math.random() * 2800,
              0.008 + Math.random() * 0.015 * this.trackState.vinyl.volume,
              0.007
            );
          }
        }, 280)
      );

      this.intervals.push(
        setInterval(() => {
          if (!this.ctx || !this.enabled || !this.trackState.train.active) return;
          const vol = this.trackState.train.volume;
          this._triggerRailThump(0, 0.055 * vol);
          this._triggerRailThump(0.22, 0.042 * vol);
        }, 1650)
      );
    }

    // ===== Procedural Vinyl Record Deck =====
    getCurrentRecord() {
      const list = MR.RECORDS || [];
      return list.find((r) => r.id === this.recordId) || list[0];
    }

    setRecord(recordId, playing) {
      if (recordId) this.recordId = recordId;
      if (typeof playing === "boolean") this.recordPlaying = playing;
      this.recordStep = 0;
      if (this.recordPlaying && this.ctx && this.enabled) {
        this._restartRecordScheduler();
      } else {
        this._stopRecordScheduler();
      }
    }

    setRecordVolume(vol) {
      this.recordVolume = Math.max(0, Math.min(1, Number(vol) || 0));
      if (this.ctx && this.recordBus) {
        this.recordBus.gain.setTargetAtTime(this.recordVolume * 0.55, this.ctx.currentTime, 0.08);
      }
    }

    _stopRecordScheduler() {
      if (this.recordTimer) {
        clearInterval(this.recordTimer);
        this.recordTimer = null;
      }
    }

    _restartRecordScheduler() {
      this._stopRecordScheduler();
      const rec = this.getCurrentRecord();
      if (!rec || !this.ctx || !this.enabled || !this.recordPlaying) return;
      const stepMs = Math.round((60 / rec.bpm / 2) * 1000);
      this._playRecordStep(rec);
      this.recordTimer = setInterval(() => {
        if (!this.ctx || !this.enabled || !this.recordPlaying) return;
        this._playRecordStep(rec);
      }, stepMs);
    }

    _playRecordStep(rec) {
      const ctx = this.ctx;
      const now = ctx.currentTime;
      const step = this.recordStep;
      const melLen = rec.melody.length;
      const chordSpan = Math.max(3, Math.floor(melLen / rec.chords.length));

      // Play warm felt-piano chord + soft sub bass on bar downbeats
      if (step % chordSpan === 0) {
        const chordIdx = Math.floor((step % melLen) / chordSpan) % rec.chords.length;
        const chord = rec.chords[chordIdx];
        chord.forEach((hz, i) => {
          const osc = ctx.createOscillator();
          osc.type = i === 0 ? "sine" : "triangle";
          osc.frequency.setValueAtTime(hz, now);
          osc.detune.value = (i - 1.5) * 3;
          const g = ctx.createGain();
          g.gain.setValueAtTime(0.0001, now);
          g.gain.linearRampToValueAtTime(i === 0 ? 0.14 : 0.075, now + 0.08);
          g.gain.exponentialRampToValueAtTime(0.0001, now + 2.3);
          osc.connect(g);
          g.connect(this.recordInput);
          osc.start(now);
          osc.stop(now + 2.4);
        });

        // Soft warm sub-bass root
        const bass = ctx.createOscillator();
        bass.type = "sine";
        bass.frequency.setValueAtTime(chord[0] * 0.5, now);
        const bg = ctx.createGain();
        bg.gain.setValueAtTime(0.0001, now);
        bg.gain.linearRampToValueAtTime(0.16, now + 0.06);
        bg.gain.exponentialRampToValueAtTime(0.0001, now + 2.1);
        bass.connect(bg);
        bg.connect(this.recordInput);
        bass.start(now);
        bass.stop(now + 2.2);
      }

      // Play delicate melody note
      const noteHz = rec.melody[step % melLen];
      if (noteHz && noteHz > 0) {
        const osc = ctx.createOscillator();
        osc.type = rec.id === "midnight-waltz" ? "sine" : "triangle";
        osc.frequency.setValueAtTime(noteHz, now);
        const g = ctx.createGain();
        g.gain.setValueAtTime(0.0001, now);
        g.gain.linearRampToValueAtTime(0.11, now + 0.025);
        g.gain.exponentialRampToValueAtTime(0.0001, now + 1.15);
        osc.connect(g);
        g.connect(this.recordInput);
        osc.start(now);
        osc.stop(now + 1.25);
      }

      this.recordStep = (this.recordStep + 1) % (melLen * 4);
    }

    _triggerPop(freq, peak, dur) {
      const ctx = this.ctx;
      const now = ctx.currentTime;
      const osc = ctx.createOscillator();
      osc.type = "triangle";
      osc.frequency.setValueAtTime(freq, now);
      osc.frequency.exponentialRampToValueAtTime(180, now + dur);
      const g = ctx.createGain();
      g.gain.setValueAtTime(peak, now);
      g.gain.exponentialRampToValueAtTime(0.0001, now + dur);
      osc.connect(g);
      g.connect(this.compressor);
      osc.start(now);
      osc.stop(now + dur + 0.01);
    }

    _triggerRailThump(delaySec, peak) {
      const ctx = this.ctx;
      const t = ctx.currentTime + delaySec;
      const osc = ctx.createOscillator();
      osc.type = "sine";
      osc.frequency.setValueAtTime(92, t);
      osc.frequency.exponentialRampToValueAtTime(42, t + 0.09);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(peak, t + 0.015);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.11);
      osc.connect(g);
      g.connect(this.compressor);
      osc.start(t);
      osc.stop(t + 0.13);
    }

    setEnabled(flag) {
      if (flag && !this.init()) return false;
      if (!this.ctx) return false;
      if (flag && this.ctx.state === "suspended") {
        this.ctx.resume().catch(() => {});
      }
      this.enabled = !!flag;
      const now = this.ctx.currentTime;
      this.masterGain.gain.setTargetAtTime(
        this.enabled ? this.masterVolume : 0,
        now,
        0.08
      );
      this._syncAllTracks();
      if (this.enabled && this.recordPlaying) {
        this._restartRecordScheduler();
      } else {
        this._stopRecordScheduler();
      }
      return this.enabled;
    }

    setMasterVolume(vol) {
      this.masterVolume = Math.max(0, Math.min(1, Number(vol) || 0));
      if (this.ctx && this.enabled) {
        this.masterGain.gain.setTargetAtTime(this.masterVolume, this.ctx.currentTime, 0.05);
      }
    }

    setTrack(id, active, volume) {
      if (!this.trackState[id]) return;
      if (typeof active === "boolean") this.trackState[id].active = active;
      if (typeof volume === "number") {
        this.trackState[id].volume = Math.max(0, Math.min(1, volume));
      }
      this._syncTrack(id);
    }

    getTrackState() {
      const copy = {};
      Object.keys(this.trackState).forEach((k) => {
        copy[k] = { ...this.trackState[k] };
      });
      return copy;
    }

    _syncTrack(id) {
      if (!this.ctx || !this.tracks[id]) return;
      const st = this.trackState[id];
      const node = this.tracks[id];
      const target = this.enabled && st.active ? node.maxGain * st.volume : 0;
      node.gain.gain.setTargetAtTime(target, this.ctx.currentTime, 0.16);
    }

    _syncAllTracks() {
      Object.keys(this.tracks).forEach((id) => this._syncTrack(id));
    }

    updateTunerSignal(strength, nearestDist) {
      if (!this.ctx || !this.enabled || !this.staticGain) return;
      const now = this.ctx.currentTime;
      const staticLevel = 0.068 * (1 - strength * 0.91);
      this.staticGain.gain.setTargetAtTime(staticLevel, now, 0.05);
      this.staticFilter.frequency.setTargetAtTime(1050 + (1 - strength) * 900, now, 0.06);

      if (nearestDist > 0.18 && nearestDist < 0.85) {
        const proximity = 1 - (nearestDist - 0.18) / 0.67;
        const pitch = 420 + nearestDist * 980;
        this.carrierOsc.frequency.setTargetAtTime(pitch, now, 0.04);
        this.carrierGain.gain.setTargetAtTime(0.011 * proximity, now, 0.04);
      } else {
        this.carrierGain.gain.setTargetAtTime(0, now, 0.05);
      }
    }

    playTuneTick() {
      if (!this.ctx || !this.enabled) return;
      const now = performance.now();
      if (now - this.lastTickTime < 45) return;
      this.lastTickTime = now;
      this._triggerPop(920, 0.012, 0.009);
    }

    playSignalLock() {
      if (!this.ctx || !this.enabled) return;
      this._playNotes([523.25, 659.25], 0.09, 0.045, "sine");
    }

    playShootingStarChime() {
      if (!this.ctx || !this.enabled) return;
      this._playNotes([1046.5, 1318.5, 1567.98], 0.07, 0.032, "sine");
    }

    playWindowLit(isResonant) {
      if (!this.ctx || !this.enabled) return;
      const notes = isResonant
        ? [440, 554.37, 659.25, 830.61, 987.77]
        : [440, 554.37, 659.25];
      this._playNotes(notes, 0.11, 0.06, "triangle");
    }

    playDawnChime() {
      if (!this.ctx || !this.enabled) return;
      this._playNotes([329.63, 440, 554.37, 659.25, 880, 1108.73], 0.14, 0.065, "sine");
    }

    _playNotes(freqs, stepSec, peak, type) {
      const ctx = this.ctx;
      const base = ctx.currentTime;
      freqs.forEach((hz, idx) => {
        const t = base + idx * stepSec;
        const osc = ctx.createOscillator();
        osc.type = type || "sine";
        osc.frequency.setValueAtTime(hz, t);
        const g = ctx.createGain();
        g.gain.setValueAtTime(0.0001, t);
        g.gain.linearRampToValueAtTime(peak, t + 0.025);
        g.gain.exponentialRampToValueAtTime(0.0001, t + 0.65);
        osc.connect(g);
        g.connect(this.compressor);
        osc.start(t);
        osc.stop(t + 0.7);
      });
    }

    getWaveformData() {
      if (!this.analyser || !this.enabled) return null;
      this.analyser.getByteTimeDomainData(this.waveformData);
      return this.waveformData;
    }

    getFrequencyData() {
      if (!this.analyser || !this.enabled) return null;
      this.analyser.getByteFrequencyData(this.freqData);
      return this.freqData;
    }

    fadeOutAndStop(durationSec) {
      if (!this.ctx || !this.enabled) return;
      const now = this.ctx.currentTime;
      this.masterGain.gain.cancelScheduledValues(now);
      this.masterGain.gain.setValueAtTime(this.masterGain.gain.value, now);
      this.masterGain.gain.linearRampToValueAtTime(0.0001, now + durationSec);
      setTimeout(() => {
        this.setEnabled(false);
      }, durationSec * 1000 + 120);
    }
  }

  MR.AudioEngine = RadioAudioEngine;
})(window);
