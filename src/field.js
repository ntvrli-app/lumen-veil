// One texel = 0.5 world units. Row zero faces -Z. Wavefronts are compact,
// analytic packets; the six persistent/transient channels live on the lattice.
// A packet's integral, not the number of frames spent in a cell, sets its dose.
const N = 128, COUNT = N * N, DX = 64 / N;
const MAX_PULSES = 24, REACH = 11.5;
const clamp = (x, lo = 0, hi = 1) => Math.max(lo, Math.min(x, hi));
const saturate = x => clamp(x);
const smooth = t => t * t * (3 - 2 * t);
const index = x => clamp((x + 32) / DX - .5, 0, N - 1);
const position = i => (i + .5) * DX - 32;
const plane = () => new Float32Array(COUNT);

// Pull back distance through a slightly folded material. Unlike independent
// per-wave noise, this makes successive waves recognize the same ridgelines.
const foldX = (x, z) => x + .19 * Math.sin(.83*z + .48*x) + .07 * Math.sin(1.5*z - 1.7*x);
const foldZ = (x, z) => z + .15 * Math.cos(.73*x - .49*z) + .08 * Math.sin(1.9*x + 1.5*z);
const ux = plane(), uz = plane(), grain = plane();
for (let i = 0; i < COUNT; i++) {
  const x = position(i % N), z = position(i >> 7);
  ux[i] = foldX(x, z);
  uz[i] = foldZ(x, z);
  grain[i] = .54 * Math.sin(ux[i]*1.4 + Math.sin(z*1.6)*1.8) *
    Math.cos(uz[i]*1.3 + Math.sin(x*.92)) + .28 * Math.cos(z*2.3 - x*3) +
    .18 * Math.sin(z*4.6 + x*1.8);
}

function bilinear(plane, x, z) {
  const ix = Math.min(N - 2, x | 0), iz = Math.min(N - 2, z | 0);
  const i = iz * N + ix, a = x - ix, b = z - iz;
  return (1-b) * (plane[i] * (1-a) + plane[i+1] * a)
       + b * (plane[i+N] * (1-a) + plane[i+N+1] * a);
}

function packet(x, z, charge, polarity, captured) {
  const energy = saturate(captured?.energy || 0);
  const phase = clamp(captured?.height || 0, -1, 1);
  return {
    x, z, charge, polarity, age: 0, speed: 6.8 + 2.2*charge, width: 1.6 + .4*charge,
    u: foldX(x,z), v: foldZ(x,z), energy, phase,
    amplitude: (.6 + .58*charge) * (1 + .45*energy),
    dose: (.238 + .17*charge) * (1 + .075*energy),
  };
}

export class Field {
  constructor() {
    this.height = plane();
    this.energy = plane();
    this.memory = plane();
    this.solid = plane();
    this.sink = plane();
    this.scar = plane();
    this.pulses = [];
    this._square = plane();
    this._light = plane();
    this._dose = plane();
    this._rgba = new Uint8Array(COUNT * 4);
    this._awake = 0;
    this._dirty = true;
  }

  sample(x, z) {
    x = index(x); z = index(z);
    return {
      height: bilinear(this.height, x, z),
      energy: bilinear(this.energy, x, z),
      memory: bilinear(this.memory, x, z),
      solid: bilinear(this.solid, x, z),
    };
  }

  // Drain a circular aperture. The local signed phase and amount of captured
  // energy travel with the player and shape the outgoing packet on release.
  capture(x, z) {
    const sample = this.sample(x,z);
    let sum = 0, phase = 0, energy = 0;
    for (let j = Math.floor(index(z-2)); j <= Math.ceil(index(z+2)); j++) {
      for (let k = Math.floor(index(x-2)); k <= Math.ceil(index(x+2)); k++) {
        const i = j*N + k, a = position(k)-x, b = position(j)-z;
        const weight = smooth(saturate(1 - .25 * (a*a + b*b)));
        sum += weight;
        phase += weight * this.height[i];
        energy += weight * this.energy[i];
        this.sink[i] = Math.max(this.sink[i], weight);
        this.height[i] *= 1 - weight;
        this.energy[i] *= 1 - weight;
      }
    }
    if (sum) {
      sample.energy = .65 * sample.energy + .35 * energy / sum;
      sample.height = .75 * sample.height + .25 * phase / sum;
    }
    this._dirty = true;
    this._awake = Math.max(2, this._awake);
    return sample;
  }

  emit(x, z, charge = 1, polarity = 1, captured = null) {
    if (![x,z,charge,polarity].every(Number.isFinite)) return null;
    const p = packet(clamp(x,-32,32), clamp(z,-32,32), saturate(charge),
      polarity < 0 ? -1 : 1, captured);
    if (this.pulses.length === MAX_PULSES) this.pulses.shift();
    this.pulses.push(p);
    this._awake = 14;
    return p;
  }

  // Integrate over a thin moving annulus. Energy and mass are separate:
  // a polarity flip inverts the wave AND removes deposited material.
  _propagate(p, dt) {
    const r = (p.age + dt*.5) * p.speed, w = p.width;
    const extent = r + w + .8;
    const loX = Math.floor(index(p.x - extent)), hiX = Math.ceil(index(p.x + extent));
    const loZ = Math.floor(index(p.z - extent)), hiZ = Math.ceil(index(p.z + extent));
    // Integral of (1 - t²)² over [-1,1] is 16/15.
    const flux = (15/16) * dt*p.speed/w * p.dose * p.polarity;
    for (let j = loZ; j <= hiZ; j++) {
      for (let k = loX; k <= hiX; k++) {
        const i = j*N + k;
        const a = ux[i] - p.u, b = uz[i] - p.v;
        const d = Math.sqrt(a*a + b*b), t = (d-r)/w;
        if (t <= -1 || t >= 1 || d >= REACH) continue;
        const q = 1 - t*t;
        const env = q*q * (1 - smooth(saturate((d-1.5)/(REACH-1.5))));
        // The source starts at r=0, so a central cell sees only half the
        // packet. Correct that clipped integral, including close neighbours.
        let norm = 1;
        if (d < w) {
          const s = d / w, s2 = s*s;
          norm = 1 / (.5 + (15/16) * s * (1 - s2*(2/3 - s2/5)));
        }
        const amp = env * p.amplitude;
        const wave = amp * p.polarity * Math.cos(4.5*t + .85*p.phase + .38*this.solid[i]);
        this.height[i] += wave;
        this._square[i] += wave*wave;
        this._light[i] += amp;
        this._dose[i] += flux * env * norm;
      }
    }
    p.age += dt;
  }

  step(dt) {
    if (this._awake <= 0 || !(dt > 0) || !Number.isFinite(dt)) return;
    // Preserve the integrated dose in case a caller skips a few render frames.
    const count = Math.ceil(Math.min(.25,dt)*60);
    dt = Math.min(.25,dt) / count;
    for (let n = 0; n < count; n++) this._tick(dt);
    this._dirty = true;
  }

  _tick(dt) {
    const {height, energy, solid, memory, sink, scar, pulses, _light, _square, _dose} = this;
    this._awake -= dt;
    height.fill(0); _square.fill(0); _light.fill(0); _dose.fill(0);
    for (let j = pulses.length - 1; j >= 0; j--) {
      const p = pulses[j];
      this._propagate(p, dt);
      if (p.age*p.speed > REACH + p.width) pulses.splice(j,1);
    }
    const decay = Math.exp(-4*dt), recovery = Math.exp(-8*dt);
    const growth = 1 - Math.exp(-1.7*dt), erosion = 1 - Math.exp(-1.35*dt);
    for (let i = 0; i < COUNT; i++) {
      const h = height[i], drain = 1 - sink[i];
      height[i] = clamp(h*drain, -2, 2);
      energy[i] = Math.max(energy[i] * decay,
        Math.min(1, (.26*_light[i] + .74*Math.abs(h)) * drain));
      sink[i] *= recovery;
      if (_dose[i] !== 0) {
        // Cross term in squared amplitude: zero for a single packet. In-phase
        // crossings accelerate deposition. Out-of-phase crossings inhibit it.
        const cross = h*h - _square[i];
        const dose = _dose[i] * clamp(1 + 1.45*cross, .12, 2.3) * (1 + .09*grain[i]);
        // Negative fronts leave a faint scar even through pristine material.
        // It changes the next growth rate, then heals under positive flux.
        scar[i] = saturate(scar[i] - dose);
        memory[i] = saturate(memory[i] + dose * (dose > 0 ? 1 - .18*scar[i] : 1.15));
      }
      if (memory[i] > .48 || solid[i] > 0) {
        const target = smooth(saturate((memory[i] - .48) / .24));
        const change = target - solid[i];
        solid[i] = Math.abs(change) < .0001 ? target :
          solid[i] + change * (change > 0 ? growth : erosion);
      }
    }
  }

  // Returned storage is reused. Upload as RGBA8, linear sampling, clamp edges.
  pack() {
    const out = this._rgba;
    if (!this._dirty) return out;
    for (let i = 0; i < COUNT; i++) {
      const j = i * 4;
      out[j] = Math.round((.5 + this.height[i]*.25) * 255);
      out[j+1] = Math.round(this.energy[i] * 255);
      out[j+2] = Math.round(this.memory[i] * 255);
      out[j+3] = Math.round(this.solid[i] * 255);
    }
    this._dirty = false;
    return out;
  }

  // A little-endian 16-bit checkpoint, including motion and pulses in flight.
  // The restore path validates every pulse before it changes the live field.
  serialize() {
    const bytes = new Uint8Array(COUNT*12), view = new DataView(bytes.buffer);
    let j = 0;
    for (const channel of [this.height, this.energy, this.memory, this.solid, this.sink, this.scar]) {
      const scale = channel === this.height ? 16383 : 65535;
      for (let i = 0; i < COUNT; i++, j+=2) {
        view.setUint16(j, Math.round(channel[i]*scale), true);
      }
    }
    let raw = '';
    for (let i = 0; i < bytes.length; i+=8192) raw += String.fromCharCode(...bytes.subarray(i,i+8192));
    const waves = this.pulses.map(p => [p.x,p.z,p.charge,p.polarity,p.age,p.phase,p.energy]);
    return {version: 1, cells: btoa(raw), waves};
  }

  restore(data) {
    if (typeof data === 'string') {
      try { data = JSON.parse(data); } catch { return false; }
    }
    if (data?.version !== 1 || typeof data.cells !== 'string' || data.cells.length !== COUNT*16 ||
        !Array.isArray(data.waves) || data.waves.length > MAX_PULSES) return false;
    let raw;
    try { raw = atob(data.cells); } catch { return false; }
    if (raw.length !== COUNT*12) return false;
    const pulses = [];
    for (const row of data.waves) {
      if (!Array.isArray(row) || row.length !== 7 || !row.every(Number.isFinite)) return false;
      const [x,z,q,sign,age,height,energy] = row;
      if (Math.abs(x)>32 || Math.abs(z)>32 || q<0 || q>1 || Math.abs(sign)!==1 ||
          age<0 || age>2 || Math.abs(height)>1 || energy<0 || energy>1) return false;
      pulses.push({...packet(x,z,q,sign,{height,energy}), age});
    }
    const bytes = Uint8Array.from(raw, c => c.charCodeAt(0));
    const view = new DataView(bytes.buffer);
    let j = 0;
    for (const channel of [this.height, this.energy, this.memory, this.solid, this.sink, this.scar]) {
      for (let i = 0; i < COUNT; i++, j+=2) {
        channel[i] = channel === this.height ? clamp(view.getInt16(j,true)/16383,-2,2)
          : view.getUint16(j,true)/65535;
      }
    }
    this.pulses = pulses;
    this._awake = 14;
    this._dirty = true;
    return true;
  }
}
