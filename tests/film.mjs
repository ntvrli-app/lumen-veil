import test from 'node:test'
import assert from 'node:assert/strict'
import {film,filmCamera,cues} from '../src/film.js'
import {screen} from '../src/render.js'

test('all 1,728 camera poses are finite and leave the closing title clear',()=>{
  for(let f=0;f<72*24;f++){
    const c=filmCamera(f/24)
    assert.ok([...c.eye,...c.forward,...c.rightDir,...c.upDir,...c.lens].every(Number.isFinite))
    assert.ok(c.eye[1]>.6)
    assert.ok(Math.abs(Math.hypot(...c.forward)-1)<1e-6)
    if(f>=64*24){
      const [x,y,z]=screen(c,[0,7,-16])
      assert.ok(z>0 && x>.64 && x<.78 && y>.41 && y<.59)
    }
  }
})

test('every release is in shot, including paired waves on the longest link',()=>{
  const frame=film()
  let count=0
  for(const [t,action] of cues){
    if(action!=='release')continue
    const {field,cam}=frame(t)
    const fronts=field.pulses.filter(p=>p.age<.02)
    assert.equal(fronts.length,t>=43?2:1)
    for(const p of fronts){
      const [x,y,z]=screen(cam,[p.x,1,p.z])
      assert.ok(z>0 && x>.1 && x<.9 && y>.1 && y<.9)
    }
    count++
  }
  assert.equal(count,15)
})
