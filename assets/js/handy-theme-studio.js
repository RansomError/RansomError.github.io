/* Handy AI · image palette engine. All pixel analysis and plugin serialization happen locally. */
(function(){
'use strict';
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const hex=a=>'#'+a.map(n=>Math.round(clamp(n,0,255)).toString(16).padStart(2,'0')).join('').toUpperCase();
const rgb=h=>[1,3,5].map(i=>parseInt(h.slice(i,i+2),16));
const lum=a=>{const x=a.map(c=>{c/=255;return c<=.04045?c/12.92:((c+.055)/1.055)**2.4});return .2126*x[0]+.7152*x[1]+.0722*x[2]};
const contrast=(a,b)=>{const x=lum(a),y=lum(b);return (Math.max(x,y)+.05)/(Math.min(x,y)+.05)};
const dist=(a,b)=>(a[0]-b[0])**2*.26+(a[1]-b[1])**2*.55+(a[2]-b[2])**2*.19;
function hsl(a){let [r,g,b]=a.map(x=>x/255),max=Math.max(r,g,b),min=Math.min(r,g,b),d=max-min,l=(max+min)/2;let h=0,s=d?d/(1-Math.abs(2*l-1)):0;if(d){h=max===r?((g-b)/d+6)%6:max===g?(b-r)/d+2:(r-g)/d+4;h*=60}return [h,s,l]}
function fromHsl(h,s,l){h=((h%360)+360)%360;s=clamp(s,0,1);l=clamp(l,0,1);let c=(1-Math.abs(2*l-1))*s,x=c*(1-Math.abs(h/60%2-1)),m=l-c/2;let a=h<60?[c,x,0]:h<120?[x,c,0]:h<180?[0,c,x]:h<240?[0,x,c]:h<300?[x,0,c]:[c,0,x];return a.map(v=>Math.round((v+m)*255))}
function extract(data){
 const bins=new Map();let total=0,avg=0;
 for(let i=0;i+3<data.length;i+=4){if(data[i+3]<128)continue;const a=[data[i],data[i+1],data[i+2]],key=(a[0]>>4)*256+(a[1]>>4)*16+(a[2]>>4);let b=bins.get(key);if(!b)bins.set(key,b={sum:[0,0,0],n:0});for(let k=0;k<3;k++)b.sum[k]+=a[k];b.n++;total++;avg+=lum(a)}
 if(!total)throw new Error('empty');
 const points=[...bins.values()].map(b=>({a:b.sum.map(x=>x/b.n),n:b.n})).sort((a,b)=>b.n-a.n);
 let centers=[points[0].a];while(centers.length<Math.min(6,points.length)){let best=null,score=-1;for(const p of points){let s=Math.min(...centers.map(c=>dist(c,p.a)))*Math.sqrt(p.n);if(s>score){best=p;score=s}}if(score<.01)break;centers.push(best.a)}
 let sums=[];
 for(let step=0;step<9;step++){sums=centers.map(()=>({sum:[0,0,0],n:0}));for(const p of points){let k=0,best=Infinity;for(let i=0;i<centers.length;i++){const d=dist(centers[i],p.a);if(d<best){best=d;k=i}}let s=sums[k];s.n+=p.n;for(let j=0;j<3;j++)s.sum[j]+=p.a[j]*p.n}
 centers=centers.map((c,i)=>sums[i].n?sums[i].sum.map(x=>x/sums[i].n):c)}
 return {avg:avg/total,clusters:centers.map((a,i)=>({a:a.map(Math.round),weight:sums[i].n/total})).filter(c=>c.weight>0).sort((a,b)=>b.weight-a.weight)};
}
function theme(prefs,palette){
 const dark=prefs.tone==='dark'||(prefs.tone==='auto'&&palette.avg<.47);
 const dom=palette.clusters[0].a,dh=hsl(dom);
 let colorful=palette.clusters.slice().sort((a,b)=>{
 const score=p=>hsl(p.a)[1]*Math.sqrt(p.weight)*(.5+Math.min(1,Math.sqrt(dist(p.a,dom))/72));return score(b)-score(a)})[0].a;
 let [h,s,l]=hsl(colorful);if(s<.08){h=dh[0];s=.14}
 const hue=dh[1]<.08?h:dh[0],sat=clamp(Math.max(dh[1]*.55,s*.24),.03,.44);
 let bg=fromHsl(hue,sat,dark?.095:.94),sf=fromHsl(hue,sat*.83,dark?.16:.985),tx=fromHsl(hue,sat*.28,dark?.955:.12);
 if(Math.min(contrast(tx,bg),contrast(tx,sf))<7)tx=dark?[255,255,255]:[12,15,20];
 let accent=fromHsl(h,clamp(s,.16,.86),dark?clamp(l,.62,.76):clamp(l,.28,.40));
 for(let i=0;i<12&&Math.min(contrast(accent,bg),contrast(accent,sf))<3;i++){l=hsl(accent)[2]+(dark?.025:-.025);accent=fromHsl(h,clamp(s,.16,.86),l)}
 const version=Number(prefs.version)||3,mode=['material','glass','drop'].includes(prefs.mode)?prefs.mode:'glass';
 const name=String(prefs.name||'Photo palette').replace(/[\x00-\x1f\x7f-\x9f]/g,'').trim().slice(0,60)||'Photo palette';
 const radius=mode==='material'?18:26,accentHex=hex(accent);
 const t={background:hex(bg),surface:hex(sf),text:hex(tx),accent:accentHex,font:'system',radius,position:'bottom',icons:'symbols',order:['back','home','reload','settings'],composer:'normal'};
 if(version>=2)Object.assign(t,{blur:mode==='material'?0:24,motion:'slide',typing:'normal',fontSize:16,opacity:92,density:'normal',wallpaperStyle:'cover'});
 if(version===3)Object.assign(t,{mode,borderColor:accentHex,borderWidth:mode==='material'?0:1,borderSides:mode==='material'?[]:['top','bottom']});
 return {format:'pluggpt',version,name,author:'Handy AI · Handy Labs',theme:t};
}
const engine={extract,theme,contrast,hex,rgb,lum};if(typeof module!=='undefined'&&module.exports){module.exports=engine;return}
function boot(){
 const root=document.querySelector('#theme-studio');if(!root)return;
 const $=s=>root.querySelector(s),file=$('#hs-photo'),img=$('#hs-photo-preview'),preview=$('#hs-preview'),state=$('#hs-status'),download=$('#hs-download'),wall=$('#hs-wallpaper'),name=$('#hs-name'),tone=$('#hs-tone'),version=$('#hs-version'),mode=$('#hs-mode');let palette=null,activeFile=null,url='',sequence=0,plugin=null,statusKey='waiting';
 const messages={waiting:['Choose an image to generate a matching theme.','Выбери изображение, чтобы подобрать тему.'],reading:['Analysing colours on this device…','Анализирую цвета на этом устройстве…'],ready:['Palette ready. Adjust the settings or download your plugin.','Палитра готова. Настрой параметры или скачай плагин.'],unsupported:['Choose a JPEG, PNG, WebP, GIF, BMP or AVIF image up to 20 MB.','Выбери JPEG, PNG, WebP, GIF, BMP или AVIF размером до 20 МБ.'],failed:['This image could not be decoded. Try a different image.','Не удалось открыть изображение. Попробуй другое.'],empty:['The image has no visible pixels.','В изображении нет видимых пикселей.'],large:['Image dimensions are too large. Choose a smaller image (up to 32 megapixels).','Слишком большой размер изображения. Выбери изображение до 32 мегапикселей.']};
 const ru=()=>document.documentElement.lang==='ru';
 function status(k){statusKey=k;state.textContent=messages[k][ru()?1:0]}
 function prefs(){return {name:name.value,tone:tone.value,version:version.value,mode:mode.value}}
 function reflect(){
   const v=Number(version.value);mode.disabled=v===1;const drop=mode.querySelector('option[value="drop"]');drop.disabled=v<3;if(v<3&&mode.value==='drop')mode.value='glass';
   $('#hs-compat').textContent=(ru()?'Совместимость: Handy Shell ':'Works with Handy Shell ')+({1:'0.1.0',2:'0.2.0',3:'0.4.4'}[v])+'+ · .pluggpt v'+v;
   if(!palette)return;plugin=theme(prefs(),palette);let t=plugin.theme;
   for(const k of ['background','surface','text','accent']){preview.style.setProperty('--hs-'+k,t[k]);const s=$('[data-hs-color='+k+']');s.querySelector('i').style.backgroundColor=t[k];s.querySelector('code').textContent=t[k]}
   preview.style.setProperty('--hs-radius',t.radius+'px');preview.dataset.style=t.mode||(t.blur?'glass':'material');
   $('#hs-contrast').textContent=(ru()?'Контраст текста: ':'Text contrast: ')+Math.min(contrast(rgb(t.text),rgb(t.background)),contrast(rgb(t.text),rgb(t.surface))).toFixed(2)+':1';
   $('#hs-extracted').replaceChildren(...palette.clusters.map(c=>{let i=document.createElement('span');i.style.backgroundColor=hex(c.a);i.title=hex(c.a);return i}));
   download.disabled=false;wall.disabled=!activeFile;$('#hs-output').hidden=false;
 }
 function clear(){sequence++;palette=null;plugin=null;activeFile=null;if(url)URL.revokeObjectURL(url);url='';img.removeAttribute('src');img.hidden=true;preview.style.removeProperty('--hs-photo');for(const k of ['background','surface','text','accent','radius'])preview.style.removeProperty('--hs-'+k);delete preview.dataset.style;file.value='';download.disabled=true;wall.disabled=true;$('#hs-output').hidden=true;status('waiting')}
 async function choose(f){
   clear();if(!f)return;
   if(!/^image\/(jpeg|png|webp|gif|bmp|avif|x-ms-bmp)$/i.test(f.type)&&!(/\.(jpe?g|png|webp|gif|bmp|avif)$/i.test(f.name)&&!f.type)){status('unsupported');return}
   if(f.size>20*1024*1024||!f.size){status('unsupported');return}
   let ticket=++sequence,object=URL.createObjectURL(f);url=object;status('reading');
   try{
     const decode=new Image();await new Promise((resolve,reject)=>{decode.onload=resolve;decode.onerror=reject;decode.src=object});
     if(ticket!==sequence)return;
     if(decode.naturalWidth*decode.naturalHeight>32000000){clear();status('large');return}
     let scale=Math.min(1,128/Math.max(decode.naturalWidth,decode.naturalHeight)),canvas=document.createElement('canvas');canvas.width=Math.max(1,Math.round(decode.naturalWidth*scale));canvas.height=Math.max(1,Math.round(decode.naturalHeight*scale));
     const ctx=canvas.getContext('2d',{willReadFrequently:true});ctx.drawImage(decode,0,0,canvas.width,canvas.height);palette=extract(ctx.getImageData(0,0,canvas.width,canvas.height).data);
     activeFile=f;img.src=object;img.hidden=false;preview.style.setProperty('--hs-photo','url("'+object+'")');reflect();status('ready')
   }catch(e){if(ticket===sequence){clear();status(e.message==='empty'?'empty':'failed')}}
 }
 function save(blob,filename){const u=URL.createObjectURL(blob),a=document.createElement('a');a.href=u;a.download=filename;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(u),60000)}
 file.addEventListener('change',()=>choose(file.files[0]));$('#hs-clear').addEventListener('click',clear);
 ['input','change'].forEach(ev=>[name,tone,version,mode].forEach(e=>e.addEventListener(ev,reflect)));
 download.addEventListener('click',()=>{if(!plugin)return;const safe=plugin.name.replace(/[^\p{L}\p{N} _-]/gu,'').trim().replace(/ +/g,'-')||'Handy-Theme';save(new Blob([JSON.stringify(plugin,null,2)+'\n'],{type:'application/octet-stream'}),safe+'.pluggpt')});
 wall.addEventListener('click',()=>{if(activeFile)save(activeFile,activeFile.name)});
 new MutationObserver(()=>{status(statusKey);reflect()}).observe(document.documentElement,{attributes:true,attributeFilter:['lang']});
 window.addEventListener('pagehide',()=>{if(url)URL.revokeObjectURL(url)});
 reflect();status('waiting');
}
function tabs(){
 const bar=document.querySelector('#hs-tabs');if(!bar)return;const panels=[...document.querySelectorAll('[data-hs-section]')];const choices=[...bar.querySelectorAll('[data-hs-tab]')];function show(p,update){if(!panels.some(x=>x.id===p))p='hs-downloads';panels.forEach(x=>x.hidden=x.id!==p);choices.forEach(x=>{x.setAttribute('aria-selected',String(x.dataset.hsTab===p));x.tabIndex=x.dataset.hsTab===p?0:-1});if(update){const u=new URL(location.href);u.searchParams.set('project','mods');u.hash=p==='hs-downloads'?'chatgpt':p;history.replaceState(null,'',u)}}
 choices.forEach((b,i)=>{b.addEventListener('click',()=>show(b.dataset.hsTab,true));b.addEventListener('keydown',e=>{let n=e.key==='ArrowRight'?(i+1)%choices.length:e.key==='ArrowLeft'?(i+choices.length-1)%choices.length:e.key==='Home'?0:e.key==='End'?choices.length-1:-1;if(n<0)return;e.preventDefault();choices[n].focus();show(choices[n].dataset.hsTab,true)})});
 const route=()=>show(location.hash.slice(1),false);window.addEventListener('hashchange',route);window.addEventListener('popstate',route);route();
}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',()=>{tabs();boot()});else{tabs();boot()}
})();
