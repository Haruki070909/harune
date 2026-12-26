/**
 * Harune True-Peak Lookahead Brickwall Limiter (AudioWorkletProcessor)
 * - 1.5 ms lookahead stereo-linked delay line
 * - 4x cubic Catmull-Rom intersample peak estimator (catches true peaks above 0 dBFS)
 * - Zero heap allocations inside process()
 * - Exposes k-rate AudioParams: ceilingDb (-1.0 dBTP wired / -1.2 dBTP BT), releaseMs, bypass
 */
class HaruneTruePeakLimiterProcessor extends AudioWorkletProcessor {
  static get parameterDescriptors() {
    return [
      {
        name: "ceilingDb",
        defaultValue: -1.0,
        minValue: -12.0,
        maxValue: 0.0,
        automationRate: "k-rate",
      },
      {
        name: "releaseMs",
        defaultValue: 80.0,
        minValue: 10.0,
        maxValue: 500.0,
        automationRate: "k-rate",
      },
      {
        name: "bypass",
        defaultValue: 0.0,
        minValue: 0.0,
        maxValue: 1.0,
        automationRate: "k-rate",
      },
    ];
  }

  constructor() {
    super();
    this.lookaheadSamples = Math.max(16, Math.round(sampleRate * 0.0015)); // 1.5 ms
    this.maxChannels = 2;
    this.delayBufs = [
      new Float32Array(this.lookaheadSamples),
      new Float32Array(this.lookaheadSamples),
    ];
    this.peakBuf = new Float32Array(this.lookaheadSamples);
    this.hist0 = new Float32Array(4); // [x-3, x-2, x-1, x]
    this.hist1 = new Float32Array(4);
    this.writeIdx = 0;
    this.envGain = 1.0;
    this.cachedReleaseMs = -1;
    this.releaseCoeff = 0.999;
    this.cachedCeilingDb = -999;
    this.ceilingLin = Math.pow(10, -1.0 / 20);
  }

  estimateTruePeak4x(h) {
    const s0 = h[0];
    const s1 = h[1];
    const s2 = h[2];
    const s3 = h[3];
    let peak = Math.max(Math.abs(s1), Math.abs(s2));
    // 4x cubic Catmull-Rom interpolation between s1 and s2
    const c0 = s1;
    const c1 = 0.5 * (-s0 + s2);
    const c2 = 0.5 * (2 * s0 - 5 * s1 + 4 * s2 - s3);
    const c3 = 0.5 * (-s0 + 3 * s1 - 3 * s2 + s3);

    for (let k = 1; k <= 3; k++) {
      const t = k * 0.25;
      const val = c0 + t * (c1 + t * (c2 + t * c3));
      const a = val < 0 ? -val : val;
      if (a > peak) peak = a;
    }
    return peak;
  }

  process(inputs, outputs, parameters) {
    const input = inputs[0];
    const output = outputs[0];
    if (!input || input.length === 0 || !output || output.length === 0) {
      return true;
    }

    const chCount = Math.min(this.maxChannels, input.length, output.length);
    const blockLen = output[0].length;
    const bypass = (parameters.bypass && parameters.bypass[0]) >= 0.5;

    const ceilingDb = parameters.ceilingDb ? parameters.ceilingDb[0] : -1.0;
    if (ceilingDb !== this.cachedCeilingDb) {
      this.cachedCeilingDb = ceilingDb;
      this.ceilingLin = Math.pow(10, Math.min(0, Math.max(-12, ceilingDb)) / 20);
    }

    const releaseMs = parameters.releaseMs ? parameters.releaseMs[0] : 80.0;
    if (releaseMs !== this.cachedReleaseMs) {
      this.cachedReleaseMs = releaseMs;
      const relSamples = Math.max(1, releaseMs * 0.001 * sampleRate);
      this.releaseCoeff = Math.exp(-1 / relSamples);
    }

    const ceiling = this.ceilingLin;
    const rel = this.releaseCoeff;
    const la = this.lookaheadSamples;
    const in0 = input[0];
    const in1 = chCount > 1 ? input[1] : in0;
    const out0 = output[0];
    const out1 = chCount > 1 ? output[1] : null;
    const d0 = this.delayBufs[0];
    const d1 = this.delayBufs[1];
    const pb = this.peakBuf;
    const h0 = this.hist0;
    const h1 = this.hist1;
    let w = this.writeIdx;
    let envGain = this.envGain;

    if (bypass) {
      for (let i = 0; i < blockLen; i++) {
        out0[i] = in0[i];
        if (out1) out1[i] = in1[i];
      }
      this.envGain = 1.0;
      return true;
    }

    const attackCoeff = 1 - Math.exp(-1 / Math.max(1, la * 0.45));

    for (let i = 0; i < blockLen; i++) {
      const s0 = in0[i];
      const s1 = in1[i];

      // Shift 4-sample history per channel for 4x cubic true-peak estimation
      h0[0] = h0[1];
      h0[1] = h0[2];
      h0[2] = h0[3];
      h0[3] = s0;

      let instPeak = this.estimateTruePeak4x(h0);
      if (chCount > 1) {
        h1[0] = h1[1];
        h1[1] = h1[2];
        h1[2] = h1[3];
        h1[3] = s1;
        const p1 = this.estimateTruePeak4x(h1);
        if (p1 > instPeak) instPeak = p1;
      }

      // Read delayed sample from lookahead buffer
      const delayed0 = d0[w];
      const delayed1 = d1[w];

      // Write incoming sample + linked peak into circular buffer
      d0[w] = s0;
      d1[w] = s1;
      pb[w] = instPeak;
      w = (w + 1) % la;

      // Scan peak window across lookahead buffer (la ~ 72 samples at 48kHz — very cheap)
      let maxWinPeak = 0;
      for (let j = 0; j < la; j++) {
        const p = pb[j];
        if (p > maxWinPeak) maxWinPeak = p;
      }

      const targetGain = maxWinPeak > ceiling ? ceiling / maxWinPeak : 1.0;

      // Instant fast lookahead pull-down, smooth musical exponential release
      if (targetGain < envGain) {
        envGain = envGain + (targetGain - envGain) * attackCoeff;
        if (targetGain < envGain * 0.995) {
          envGain = targetGain;
        }
      } else {
        envGain = envGain * rel + targetGain * (1 - rel);
      }
      if (envGain > 1.0) envGain = 1.0;

      let y0 = delayed0 * envGain;
      let y1 = delayed1 * envGain;
      // Brickwall safety clamp in case of pathological NaN/Inf or extreme spike
      if (!Number.isFinite(y0)) y0 = 0;
      else if (y0 > ceiling) y0 = ceiling;
      else if (y0 < -ceiling) y0 = -ceiling;

      out0[i] = y0;
      if (out1) {
        if (!Number.isFinite(y1)) y1 = 0;
        else if (y1 > ceiling) y1 = ceiling;
        else if (y1 < -ceiling) y1 = -ceiling;
        out1[i] = y1;
      }
    }

    this.writeIdx = w;
    this.envGain = envGain;
    return true;
  }
}

registerProcessor("harune-true-peak-limiter", HaruneTruePeakLimiterProcessor);
