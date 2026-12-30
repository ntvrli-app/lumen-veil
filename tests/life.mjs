import test from 'node:test'
import assert from 'node:assert/strict'
import {Field} from '../src/field.js'
import {Life} from '../src/life.js'

function run(life, field, count){
  for(let n=0;n<count;n++){
    field.step(1/60)
    life.update(field,1/60)
  }
}
function flock(life){
  const rays=[], data=life.uniforms()
  for(let i=0;i<data.length;i+=4){
    if(data[i+3]>.15)rays.push(data.slice(i,i+4))
  }
  return rays
}
const mean=(list,fn)=>list.reduce((n,row)=>n+fn(row),0)/list.length

test('the film and browser get identical poses for identical ticks',()=>{
  const a=new Life(), b=new Life(), f=new Field()
  const xyz=a.uniforms(), heading=a.headings()
  assert.ok(xyz instanceof Float32Array && xyz.length===48)
  assert.ok(heading instanceof Float32Array && heading.length===24)
  const still=xyz.slice()
  a.update(f,0)
  assert.deepEqual(a.uniforms(),still)
  for(let n=0;n<200;n++){
    a.update(f,1/30)
    b.update(f,1/60)
    b.update(f,1/60)
  }
  assert.equal(a.uniforms(),xyz)
  assert.equal(a.headings(),heading)
  assert.deepEqual(a.uniforms(),b.uniforms())
  assert.deepEqual(a.headings(),b.headings())
  assert.notDeepEqual(a.uniforms(),still)
  for(let i=0;i<12;i++){
    assert.ok(Math.abs(Math.hypot(heading[i*2],heading[i*2+1])-1)<1e-6)
  }
})

test('a passing front lights and lifts nearby rays without mutating the field',()=>{
  const f=new Field(), a=new Life(), b=new Life(), flat=new Field()
  const [x,,z]=a.uniforms()
  f.emit(x+2,z)
  for(let n=0;n<27;n++){
    f.step(1/60)
    a.update(f,1/60)
    b.update(flat,1/60)
  }
  assert.ok(a.uniforms()[1]>b.uniforms()[1]+.45)
  assert.ok(a.uniforms()[3]>b.uniforms()[3]+.1)
  const checkpoint=f.serialize()
  a.update(f,.15)
  assert.deepEqual(f.serialize(),checkpoint)
})

test('an isolated island recruits schools, then erosion drives the rays away',()=>{
  const f=new Field(), life=new Life()
  const distance=([x,,z])=>Math.hypot(x-12,z+4)
  run(life,f,130)
  assert.equal(flock(life).length,3)
  f.emit(12,-4)
  run(life,f,90)
  assert.ok(flock(life).length>3)
  f.emit(12,-4)
  run(life,f,560)
  const gathered=flock(life)
  assert.ok(gathered.length>=6)
  assert.ok(mean(gathered,distance)<6)
  assert.ok(mean(gathered,r=>r[1])>3)
  f.emit(12,-4,1,-1)
  run(life,f,90)
  f.emit(12,-4,1,-1)
  run(life,f,560)
  assert.equal(flock(life).length,3)
  assert.ok(mean(flock(life),distance)>6)
})

test('all four schools can emerge and remain bounded under rapid changes',()=>{
  const f=new Field(), life=new Life()
  for(const [x,z] of [[0,4],[-8,-4],[8,-5]]){
    f.emit(x,z)
    f.emit(x,z)
  }
  run(life,f,240)
  assert.equal(flock(life).length,12)
  for(let i=0;i<160;i++){
    if(!(i%5))f.emit(20*Math.cos(i),20*Math.sin(i),1,i%2?1:-1)
    f.step(.15)
    life.update(f,.15)
    const p=life.uniforms()
    for(let j=0;j<p.length;j+=4){
      assert.ok(Math.abs(p[j])<26&&Math.abs(p[j+2])<26)
      assert.ok(p[j+1]>.5&&p[j+1]<7)
      assert.ok(p[j+3]>=0&&p[j+3]<=1)
    }
  }
})
