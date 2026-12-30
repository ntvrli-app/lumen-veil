// Build a single standalone Cloudflare module. The film mix is a separate
// data module, avoiding a large base64 parse on every cold start.
import {readFileSync as read,readdirSync,mkdirSync,writeFileSync} from 'node:fs'
const types={html:'text/html; charset=UTF-8',css:'text/css; charset=UTF-8',svg:'image/svg+xml',js:'text/javascript; charset=UTF-8',webp:'image/webp',jpg:'image/jpeg'}
const files=['art/cover.jpg','index.html','style.css','mark.svg','caustics.webp',...readdirSync('src').filter(x=>x.endsWith('.js')).map(x=>'src/'+x)]
const assets={}
for(const file of files){
  const ext=file.split('.').pop()
  assets['/'+file]=[types[ext],read(file,['jpg','webp'].includes(ext)?'base64':'utf8')]
}
const code=`import audio from './score.m4a';
const assets=${JSON.stringify(assets)};
export default {
  fetch(request){
    const path=new URL(request.url).pathname;
    if(!['GET','HEAD'].includes(request.method))return new Response('Method not allowed',{status:405});
    const head=request.method==='HEAD';
    const headers=new Headers({
      "Cache-Control":"public, max-age=0, must-revalidate",
      "X-Content-Type-Options":"nosniff",
      "Referrer-Policy":"no-referrer",
      "Content-Security-Policy":"default-src 'self'; img-src 'self' data: blob:; style-src 'self' 'unsafe-inline'; media-src 'self' blob:; object-src 'none'; base-uri 'none'"
    });
    if(path==='/score.m4a'){
      const n=audio.byteLength;
      headers.set('Content-Type','audio/mp4');
      headers.set('Accept-Ranges','bytes');
      headers.set('Cache-Control','public, max-age=86400');
      const range=request.headers.get('Range')?.match(/^bytes=(\\d+)-(\\d*)$/);
      if(range){
        const a=Number(range[1]),b=range[2]?Math.min(Number(range[2]),n-1):n-1;
        if(a>b)return new Response(null,{status:416,headers:{'Content-Range':'bytes */'+n}});
        headers.set('Content-Range','bytes '+a+'-'+b+'/'+n);
        headers.set('Content-Length',b-a+1);
        return new Response(head?null:audio.slice(a,b+1),{status:206,headers});
      }
      headers.set('Content-Length',n);
      return new Response(head?null:audio,{headers});
    }
    const entry=assets[path==='/'?'/index.html':path];
    if(!entry)return new Response('Not found',{status:404});
    const [type,content]=entry;
    headers.set('Content-Type',type);
    const body=['image/webp','image/jpeg'].includes(type)?Uint8Array.from(atob(content),c=>c.charCodeAt(0)):content;
    return new Response(head?null:body,{headers});
  }
};`
mkdirSync('build',{recursive:true})
writeFileSync('build/worker.mjs',code)
writeFileSync('build/score.m4a',read('score.m4a'))
