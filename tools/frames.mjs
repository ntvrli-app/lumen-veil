// Export identical simulation and mesh data for offline EGL rendering.
import {mkdirSync,writeFileSync,openSync,writeSync,closeSync} from 'node:fs'
import * as shaders from '../src/shaders.js'
import {random,grid,basin,shards,ranges,dust} from '../src/geometry.js'
import {film} from '../src/film.js'
const fps=Number(process.argv[2]||24)
const frame=film(),rand=random(66),param=(x,y,k)=>[x,y,k,0,0,0]
const meshes={rays:grid(30,10,param,52),crown:grid(64,14,param,14),landscape:ranges(),water:basin(300),crystals:shards(),
  silk:grid(144,30,param,4),halo:grid(300,4,param,3),sparkle:dust(4700),seeds:grid(1,1,param,4),bridges:grid(96,18,param,3)}
const noise=Array.from({length:256*256*4},()=>Math.floor(rand()*256))
mkdirSync('build',{recursive:true})
writeFileSync('build/config.json',JSON.stringify({shaders,meshes,noise}))
const f=openSync('build/fields.bin','w'),frames=[]
for(let i=0;i<72*fps;i++){
  const {field,cam,targets,...rest}=frame(i/fps)
  writeSync(f,field.pack())
  frames.push({...cam,...rest,targets:targets.flat()})
}
closeSync(f)
writeFileSync('build/frames.json',JSON.stringify(frames))
console.log('Exported',frames.length,'frames')
