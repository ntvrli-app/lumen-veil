import { Field } from './field.js';

export const points = [[0,4],[-8,-4],[8,-5]];
const clamp = n => Math.min(1, Math.max(0,n));
const edges = points.map(([x,z], i) => {
  const [a,b] = points[(i+1)%3], dx = a-x, dz = b-z;
  return {x,z,dx,dz, length: Math.hypot(dx,dz), mx: (x+a)/2, mz: (z+b)/2};
});
const nearest = (x,z) => points.findIndex(([a,b]) => Math.hypot(x-a,z-b) <= 2.4);

// A meeting of synchronized fronts seeds a thin filament in the material.
// It still has to grow and can be eroded like any other part of the field.
function seal(field, {x,z,dx,dz,length,mx,mz}) {
  for (let i = 0; i < field.memory.length; i++) {
    const u = (i%128 + .5)*.5 - 32 - x, v = ((i>>7) + .5)*.5 - 32 - z;
    const t = clamp((u*dx + v*dz)/(length*length));
    const r2 = (u-t*dx)**2 + (v-t*dz)**2;
    if (r2 < 1.44) {
      const core = clamp((1.44-r2)/1.3);
      field.memory[i] = Math.max(field.memory[i], .79*core);
    }
  }
  field.emit(mx,mz,1,1);
}

// Two check bytes catch damaged or truncated shared landscapes.
function checksum(bytes) {
  let a=0, b=0;
  for (let i=0; i<1024; i++) { a=(a+bytes[i])%255; b=(b+a)%255; }
  return [a,b];
}

export class Journey {
  constructor() {
    this.field = new Field();
    this.stage = 0;
    this.progress = [false,false,false];
    this.casts = 0;
    this.pending = [null,null,null];
  }

  capture(x,z) {
    return {...this.field.capture(x,z), x, z, id: nearest(x,z)};
  }

  release(x,z,charge=1,polarity=1,captured=null) {
    if (![x,z,charge,polarity].every(Number.isFinite)) return null;
    const a = captured?.id, b = nearest(x,z);
    this.casts++;
    if (!Number.isInteger(a) || a < 0 || a > 2 || b < 0 || a === b)
      return this.field.emit(x,z,charge,polarity,captured);

    // A linked cast focuses both endpoints on the seeds. Both fronts have
    // the same speed so the player can aim in either direction.
    const i = (a+1)%3 === b ? a : b;
    const q = .25 + .75*clamp(charge);
    const focused = {height: captured.height, energy: .15 + .85*(captured.energy || 0)};
    this.field.emit(...points[a],q,polarity,focused);
    const p = this.field.emit(...points[b],q,polarity,focused);
    if (this.stage===2 && polarity>0 && !this.progress[i] && !this.pending[i]) {
      this.pending[i] = {age: 0, meet: Math.max(.8, edges[i].length/(2*p.speed)+.04)};
    }
    return p;
  }

  step(dt) {
    if (!(dt>0) || !Number.isFinite(dt)) return;
    dt = Math.min(dt,.25);
    this.field.step(dt);
    if (this.stage===3) return;
    for (let i=0; i<3; i++) {
      if (this.stage===2) {
        const event = this.pending[i];
        if (!event) continue;
        event.age += dt;
        if (event.age < event.meet) continue;
        const edge = edges[i];
        if (this.field.sample(edge.mx,edge.mz).memory <= .1) {
          // A counterfront may have cancelled the cast. Permit a new attempt.
          if (event.age > event.meet+.45) this.pending[i] = null;
          continue;
        }
        this.pending[i] = null;
        seal(this.field,edge);
      } else {
        const {solid} = this.field.sample(...points[i]);
        if (!(this.stage===0 ? solid>.48 : solid<.18)) {
          this.progress[i] = false;
          continue;
        }
      }
      if (!this.progress[i]) {
        this.progress[i] = true;
        this.onBloom?.(i);
      }
    }
    if (this.progress.every(Boolean)) {
      this.stage++;
      if (this.stage<3) this.progress.fill(false);
      this.onStage?.(this.stage);
    }
  }

  targets() {
    return points.map(([x,z],i) => {
      const {solid,memory} = this.field.sample(x,z);
      let fill = 1;
      if (!this.progress[i]) {
        if (this.stage===0) fill = .5*(clamp(memory/.64)+clamp(solid/.48));
        if (this.stage===1) fill = .5*(clamp((.68-memory)/.22)+clamp((.48-solid)/.3));
        if (this.stage===2) {
          const p = this.pending[i];
          fill = p ? .95*clamp(p.age/p.meet) : 0;
        }
      }
      return [x,z,solid,fill];
    });
  }

  serialize() {
    return {
      version: 1, stage: this.stage, casts: this.casts, progress: [...this.progress],
      pending: this.pending.map(p => p && {...p}), field: this.field.serialize()
    };
  }

  restore(data) {
    if (data?.version!==1 || !Number.isInteger(data.stage) || data.stage<0 || data.stage>3 ||
        !Number.isSafeInteger(data.casts) || data.casts<0 || !Array.isArray(data.progress) ||
        data.progress.length!==3 || !Array.isArray(data.pending) || data.pending.length!==3) return false;
    for (let i=0; i<3; i++) {
      if (typeof data.progress[i] !== 'boolean') return false;
      const p = data.pending[i];
      if (p!==null && (data.stage!==2 || data.progress[i] || !Number.isFinite(p?.age) ||
          !Number.isFinite(p?.meet) || p.meet<.8 || p.meet>1.3 || p.age<0 || p.age>p.meet+.45)) return false;
    }
    if (!this.field.restore(data.field)) return false;
    this.stage = data.stage;
    this.progress = [...data.progress];
    this.casts = data.casts;
    this.pending = data.pending.map(p => p && {age:p.age, meet:p.meet});
    return true;
  }

  // Links are postcards, not checkpoints. Average 4x4 cells into one byte
  // (memory and solid, four bits each). No cast history or account data.
  link() {
    const bytes = new Uint8Array(1026);
    for (let i=0; i<1024; i++) {
      const start = (i>>5)*512 + (i%32)*4;
      let memory=0, solid=0;
      for (let j=0; j<16; j++) {
        const k = start + (j>>2)*128 + (j%4);
        memory += this.field.memory[k];
        solid += this.field.solid[k];
      }
      bytes[i] = (Math.round(memory*15/16)<<4) | Math.round(solid*15/16);
    }
    bytes.set(checksum(bytes),1024);
    return 'lv1.' + btoa(String.fromCharCode(...bytes)).replaceAll('+','-').replaceAll('/','_');
  }

  loadLink(str) {
    if (typeof str!=='string' || str.length!==1372 || !/^lv1\.[A-Za-z0-9_-]+$/.test(str)) return false;
    const raw = atob(str.slice(4).replaceAll('-','+').replaceAll('_','/'));
    const bytes = Uint8Array.from(raw,c => c.charCodeAt(0));
    const [a,b] = checksum(bytes);
    if (a!==bytes[1024] || b!==bytes[1025]) return false;
    const field = new Field();
    // Bilinear reconstruction in texel-centred coordinates avoids block edges.
    for (let i=0; i<128*128; i++) {
      const u = Math.min(31,Math.max(0,(i%128+.5)/4-.5));
      const v = Math.min(31,Math.max(0,((i>>7)+.5)/4-.5));
      const x = Math.min(30,u|0), z = Math.min(30,v|0);
      const k = z*32+x, du=u-x, dv=v-z;
      for (const shift of [0,4]) {
        const val = j => ((bytes[j]>>shift)&15)/15;
        const p = (1-du)*val(k)+du*val(k+1);
        const q = (1-du)*val(k+32)+du*val(k+33);
        (shift ? field.memory : field.solid)[i] = p*(1-dv)+q*dv;
      }
    }
    this.field = field;
    this.casts = 0;
    this.stage = 3;
    this.progress.fill(true);
    this.pending.fill(null);
    return true;
  }
}
