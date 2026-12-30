import test from 'node:test'
import assert from 'node:assert/strict'
import {Field} from '../src/field.js'
import {Reef,canopy} from '../src/reef.js'

test('a second overlap builds a spanning canopy and a cut brings it down',()=>{
  const field=new Field(), reef=new Reef()
  function settle(){for(let i=0;i<180;i++){field.step(1/60);reef.update(field,1/60)}}
  for(let i=0;i<2;i++){
    field.emit(16,8);field.emit(16,16)
    settle()
    if(!i)assert.equal(canopy(field).picked.length,0)
  }
  assert.ok(reef.uniforms(field).length>0)
  const restored=new Field()
  assert.ok(restored.restore(field.serialize()))
  assert.equal(canopy(restored).picked.length,canopy(field).picked.length)
  for(let i=0;i<3;i++){field.emit(16,12,1,-1);settle()}
  assert.equal(reef.uniforms(field).length,0)
})
