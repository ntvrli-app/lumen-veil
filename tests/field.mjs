import assert from 'node:assert/strict';
import test from 'node:test';
import { Field } from '../src/field.js';

function advance(field, frames, hz = 60) {
  for (let i = 0; i < frames; i++) field.step(1/hz);
}

function close(a, b, tolerance = .001) {
  assert.ok(Math.abs(a-b) < tolerance, `${a} ≉ ${b} within ${tolerance}`);
}

test('RGBA8 represents texel centres with row zero at negative Z', () => {
  const f = new Field(), bytes = f.pack();
  assert.equal(bytes.length, 128*128*4);
  assert.deepEqual([...bytes.slice(0,4)], [128,0,0,0]);
  f.emit(-31.75, -31.75);
  advance(f, 1);
  const s = f.sample(-31.75,-31.75);
  assert.ok(s.height > .9);
  assert.equal(bytes, f.pack());
  assert.deepEqual([...bytes.slice(0,4)],
    [.5+s.height/4,s.energy,s.memory,s.solid].map(x => Math.round(255*x)));
  assert.deepEqual([...bytes.slice(-4)], [128,0,0,0]);
  assert.deepEqual(f.sample(-32,-32), s);
});

test('a passing crest is captured, drained and transferred to a distant pulse', () => {
  const f = new Field(), p = f.emit(0,0,1);
  assert.equal(p.speed,9);
  advance(f,28);
  assert.ok(f.sample(4,0).energy > .7 && f.sample(4,0).height > .6);
  assert.ok(f.sample(7,0).energy < .01);
  const taken = f.capture(4,0);
  assert.ok(taken.energy > .6 && taken.height > .4);
  assert.ok(f.sample(4,0).energy < .02);
  assert.ok(f.sample(4,0).height < .02);
  const redrawn = f.emit(20,20,1,1,taken);
  assert.ok(redrawn.amplitude > 1.2*p.amplitude);
  assert.ok(redrawn.phase > .4);
  assert.equal(f.emit(-20,20,0,-1).speed, 6.8);
  advance(f,90);
  assert.ok(f.sample(20,20).memory > f.sample(0,0).memory);
});

test('one pass primes, two grow, reversing polarity erodes gradually', () => {
  const f = new Field();
  f.emit(0,0);
  advance(f,60);
  close(f.sample(0,0).memory,.41,.02);
  assert.equal(Math.max(...f.solid),0);
  assert.ok(f.sample(8,0).memory > .07);
  assert.equal(f.sample(13,0).memory,0);
  f.emit(0,0);
  advance(f,60);
  assert.ok(f.sample(0,0).solid > .7 && f.sample(0,0).solid < .9);
  advance(f,120);
  assert.ok(f.sample(0,0).solid > .98);
  assert.ok(f.sample(4,0).solid > .8);
  assert.ok(f.sample(8,0).solid < .01);
  f.emit(0,0,1,-1);
  advance(f,30);
  assert.ok(f.sample(0,0).solid > .4 && f.sample(0,0).solid < .7);
  advance(f,180);
  assert.ok(f.sample(0,0).solid < .02);
  f.emit(0,0,1,-1);
  advance(f,60);
  close(f.sample(0,0).memory,0);
});

test('timing changes the surviving pattern, even at equal total input', () => {
  const overlap = new Field(), spaced = new Field(), cancelled = new Field();
  overlap.emit(-5.5,0); overlap.emit(5.5,0);
  spaced.emit(-5.5,0);
  cancelled.emit(0,0); cancelled.emit(0,0,1,-1);
  advance(spaced,60);
  spaced.emit(5.5,0);
  advance(spaced,180);
  advance(overlap,180);
  advance(cancelled,100);
  assert.ok(overlap.sample(0,0).solid > spaced.sample(0,0).solid + .4);
  assert.ok(overlap.sample(0,0).memory > spaced.sample(0,0).memory + .08);
  close(Math.max(...cancelled.memory), 0);
  close(Math.max(...cancelled.solid), 0);
});

test('in-flight save restores the same finish and rejects malformed input atomically', () => {
  const f = new Field(), g = new Field();
  f.emit(-2.4,3,.82);
  advance(f,36);
  f.emit(3.25,4,1,1,f.capture(2,3));
  advance(f,7);
  const saved = JSON.stringify(f.serialize());
  assert.ok(saved.length < 500000);
  assert.equal(g.restore(saved),true);
  for (const [x,z] of [[-2.4,3],[2,3],[4,4]]) {
    const a = f.sample(x,z), b = g.sample(x,z);
    for (const v in a) close(a[v],b[v],.0001);
  }
  const before = g.serialize();
  assert.equal(g.restore('{'),false);
  assert.equal(g.restore({...before,waves:[[1,1,NaN,1,0,0,0]]}),false);
  assert.equal(g.restore({...before,cells:'broken'}),false);
  assert.deepEqual(g.serialize(),before);
  advance(f,150);
  advance(g,75,30);
  for (const channel of ['solid','memory']) {
    let error = 0;
    for (let i = 0; i < f[channel].length; i++) {
      error = Math.max(error,Math.abs(f[channel][i]-g[channel][i]));
    }
    assert.ok(error < .001);
  }
});

test('crowded input is bounded, expires and cannot trigger spontaneous distant growth', () => {
  const f = new Field();
  for (let i=0; i<36; i++) f.emit(20,22, .4 + .6*(i%3)/2, i%4 ? 1 : -1);
  assert.equal(f.pulses.length,24);
  advance(f,30);
  for (const ch of ['height','energy','memory','solid']) {
    const hi = ch==='height' ? 2 : 1, lo = ch==='height' ? -2 : 0;
    assert.ok(f[ch].every(v => v >= lo && v <= hi));
  }
  advance(f,120);
  assert.equal(f.pulses.length,0);
  assert.equal(Math.max(...f.height),0);
  assert.equal(f.sample(0,0).memory,0);
  assert.equal(f.sample(0,0).solid,0);
});
