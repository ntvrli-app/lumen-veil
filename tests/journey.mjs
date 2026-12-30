import test from 'node:test';
import assert from 'node:assert/strict';
import { Journey, points } from '../src/journey.js';

function run(game, frames) {
  for (let n=0; n<frames; n++) game.step(1/60);
}

function cast(game, from, to=from, sign=1, charge=1) {
  return game.release(...points[to],charge,sign,game.capture(...points[from]));
}

test('capture radius and cast count distinguish free casts from seed-to-seed casts', () => {
  const g = new Journey();
  assert.deepEqual(g.targets(),points.map(([x,z])=>[x,z,0,0]));
  assert.equal(g.capture(2.4,4).id,0);
  assert.equal(g.capture(2.401,4).id,-1);
  const from = g.capture(-7,-3);
  assert.deepEqual([from.x,from.z,from.id],[-7,-3,1]);
  g.release(-5,0,1,1,from);
  assert.equal(g.field.pulses.length,1);
  cast(g,1,1);
  assert.equal(g.field.pulses.length,2);
  const p = g.release(9,-6,1,1,from);
  assert.equal(g.field.pulses.length,4);
  assert.deepEqual([p.x,p.z],points[2]);
  assert.equal(g.casts,3);
  assert.deepEqual(g.pending,[null,null,null]);
});

test('play all three acts, reload a wave in flight, and keep casting after the finale', () => {
  let g = new Journey();
  const stages=[], blooms=[];
  function bind(game) {
    game.onStage = stage=>stages.push(stage);
    game.onBloom = i=>blooms.push([game.stage,i]);
  }
  bind(g);
  for (let i=0;i<3;i++) {
    cast(g,i); run(g,60);
    const fill = g.targets()[i][3];
    assert.ok(fill>0 && fill<1);
    cast(g,i); run(g,60);
  }
  assert.equal(g.stage,1);
  assert.deepEqual(g.progress,[false,false,false]);
  for (let i=0;i<3;i++) { cast(g,i,i,-1); run(g,60); }
  run(g,90);
  assert.equal(g.stage,2);
  assert.deepEqual(g.progress,[false,false,false]);

  // Test both directions and the lowest charge at the widest separation.
  cast(g,1,0,1,0);
  run(g,30);
  assert.equal(g.progress[0],false);
  assert.ok(g.targets()[0][3] > 0 && g.targets()[0][3] < 1);
  const saved = JSON.parse(JSON.stringify(g.serialize()));
  const h = new Journey();
  bind(h);
  assert.equal(h.restore(saved),true);
  g = h;
  run(g,45);
  assert.deepEqual(g.progress,[true,false,false]);
  assert.ok(g.field.pulses.some(p=>p.x===-4 && p.z===0 && p.polarity===1));
  cast(g,1,2,1,0); run(g,100);
  assert.deepEqual(g.progress,[true,true,false]);
  cast(g,0,2,1,0); run(g,100);
  assert.deepEqual(g.progress,[true,true,true]);
  assert.equal(g.casts,12);
  assert.equal(g.stage,3);
  assert.deepEqual(stages,[1,2,3]);
  assert.deepEqual(blooms, [0,1,2].flatMap(s=>[0,1,2].map(i=>[s,i])));
  run(g,90);
  assert.ok(g.field.sample(0,-4.5).solid>.85);
  const before = g.field.sample(20,20).memory;
  g.release(20,20,1);
  run(g,50);
  assert.ok(g.field.sample(20,20).memory > before+.25);
  assert.equal(g.casts,13);
  assert.deepEqual(stages,[1,2,3]);
});

test('wrong polarity, repeated endpoints and free captures cannot close a link', () => {
  const g = new Journey();
  g.stage = 2;
  cast(g,1,2,-1);
  cast(g,1,1);
  g.release(...points[1],1,1,g.capture(-20,10));
  run(g,120);
  assert.deepEqual(g.progress,[false,false,false]);
  assert.deepEqual(g.pending,[null,null,null]);
});

test('a shared landscape opens in free play without a private checkpoint', () => {
  const g = new Journey(), h = new Journey();
  cast(g,0); run(g,50);
  cast(g,0); run(g,180);
  const link = g.link();
  assert.match(link,/^lv1\.[a-zA-Z0-9_-]+$/);
  assert.ok(link.length < 1600);
  assert.equal(h.loadLink(link),true);
  assert.equal(h.stage,3);
  assert.equal(h.casts,0);
  assert.equal(h.field.pulses.length,0);
  assert.ok(h.field.sample(...points[0]).solid > .9);
  assert.ok(h.field.sample(...points[0]).memory > .72);
  assert.equal(h.field.sample(-20,-20).memory,0);

  const snapshot = h.serialize();
  const broken = link.slice(0,4)+'B'+link.slice(5);
  for (const bad of [broken, link.slice(1), link+'#', null, 'lv1.💡']) {
    assert.equal(h.loadLink(bad),false);
  }
  assert.equal(h.restore({...snapshot,stage:4}),false);
  assert.equal(h.restore({...snapshot,pending:[{meet:.92,age:0},null,null]}),false);
  assert.equal(h.restore({...snapshot,field:null}),false);
  assert.deepEqual(h.serialize(),snapshot);
});
