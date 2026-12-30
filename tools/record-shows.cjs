// 从早期的三个学习站录屏脚本拆出真实操作，使用全新的浏览器上下文。
// node record-shows.cjs [vision|review]，不传参数会录两组。
const { chromium }=require('playwright')
const fs=require('node:fs')
const path=require('node:path')
const { execFileSync }=require('node:child_process')
const assert=require('node:assert/strict')
const { performance }=require('node:perf_hooks')
const size={width:1280,height:900}
const base='https://damocles1-study.github.io/'
const shots={
 vision:[
  ['pcb-microvia/#angle',8,async({p,hit,check})=>{
   await hit(1,'#middle'); await check('#degree','3.75')
   await hit(3.35,'#zero')
   await hit(4.85,'#addRays')
   await check('#firstPeak','0.119');await check('#bothPeak','2.214')
  }],
  ['pcb-microvia/threshold/index.html#sample=2&limit=25',7,async({hit,check})=>{
   await check('#extra','34')
   await hit(1.9,'[data-t="40"]')
   await check('#miss','38');await check('#extra','0')
   await hit(4.5,'[data-t="25"]');await check('#miss','14');await check('#extra','34')
  }],
  ['microsight/#shift',7,async({hit,check})=>{
   await check('#pair','45 框');await check('#pair','2 框')
   await hit(1.8,'#modes button',1)
   await hit(3.6,'#modes button',0)
   await hit(4.75,'#nav button',1)
   await check('#pair','REVIEW')
  }],
  ['qujing-vision/#104',8,async({p,hit,check,at})=>{
   await check('#result','11 命中');await check('#counts','90/112')
   await hit(1.2,'#reveal')
   await at(3.1);await p.locator('#score').press('End')
   assert(!(await p.locator('#counts').innerText()).includes('90/112'))
   await hit(5.25,'#reset');await check('#counts','90/112')
  }]
 ],
 review:[
  ['kaoyan-408/模拟器_循环队列.html',8,async({hit,check})=>{
   await hit(.75,'#fill')
   await hit(2.1,'#enq')
   await hit(4,'#deq')
   await hit(5.5,'#enq')
  }],
  ['math1-review-center/精读版/第13章_多元函数微分学.html?example=parabola#t1-fn',7,async({p,hit,at})=>{
   await hit(1,'#t1-path [data-p="lin"]')
   await hit(2.6,'#t1-path [data-p="par"]')
   const k=p.locator('#t1-k'),b=await k.boundingBox()
   await at(3.85)
   await p.mouse.move(b.x+b.width*.66,b.y+b.height/2)
   await p.mouse.down()
   for(let n=1;n<=28;n++){await p.mouse.move(b.x+b.width*(.66-.33*n/28),b.y+b.height/2);await p.waitForTimeout(40)}
   await p.mouse.up()
   assert(Number(await k.inputValue())<0)
  }],
  ['kaoyan-english/新版/演示阅读.html?tab=read',7,async({hit})=>{
   await hit(.95,'#frame')
   await hit(3.05,'#p1 .zbtn')
   await hit(4.9,'#spot')
  }],
  ['kaoyan-politics/讲义/演示.html',8,async({hit})=>{
   await hit(1,'#reciteBtn')
   await hit(2.55,'.rtool [data-a=next]')
   await hit(4,'.rtool [data-a=next]')
   await hit(6.2,'.rtool [data-a=off]')
  }]
 ]
}
const media=(exe,args)=>execFileSync(exe,args,{encoding:'utf8',maxBuffer:256000})
async function record(browser,dir,[site,duration,run],i) {
 const context=await browser.newContext({locale:'zh-CN',viewport:size,deviceScaleFactor:1,recordVideo:{dir,size},permissions:[],serviceWorkers:'block'})
 const p=await context.newPage(),video=p.video(),errors=[]
 p.setDefaultTimeout(8000)
 p.on('pageerror',e=>errors.push(e.message))
 p.on('response',r=>{if(r.status()>=400)errors.push([r.status(),r.url()])})
 try {
  const response=await p.goto(base+site,{waitUntil:'load',timeout:55000})
  assert.equal(response.status(),200)
  await p.evaluate(()=>document.fonts.ready)
  await p.waitForTimeout(1200)
  const start=performance.now()
  const at=async t=>p.waitForTimeout(Math.max(0,Math.round(t*1000-performance.now()+start)))
  async function hit(t,sel,n=0){
   const el=p.locator(sel).nth(n)
   await at(t-.26);await el.hover()
   await at(t);await el.click()
  }
  async function check(sel,expected){assert((await p.locator(sel).innerText()).includes(expected),sel+' did not show '+expected)}
  await run({p,at,hit,check})
  assert(performance.now()-start<duration*1000,'Please retry on a less busy machine')
  await at(duration+.36)
  assert.deepEqual(errors,[])
  // 用录制完成后的空白页做切点，避免上下文关闭时的等待吞掉第一次操作。
  await p.goto('about:blank')
  await p.waitForTimeout(520)
 } finally {await context.close()}
 const f=await video.path()
 const gray=execFileSync('ffmpeg',['-loglevel','error','-i',f,'-vf','fps=25,scale=48:34:flags=area,format=gray','-f','rawvideo','-'],{maxBuffer:9600000})
 const area=48*34
 let k=gray.length/area
 while(k>0&&gray.subarray((k-1)*area,k*area).every(v=>v>245)) k--
 assert(k>0&&gray.length/area-k>=4,'Missing end marker')
 const cut=k/25-duration-.36
 assert(cut>0)
 const out=i+'.mp4'
 media('ffmpeg',['-loglevel','error','-nostdin','-i',f,'-ss',cut.toFixed(3),'-frames:v',String(25*duration),'-an','-vf','fps=25,format=yuv420p','-c:v','libx264','-threads','3','-crf','16','-preset','fast','-movflags','+faststart',path.join(dir,out)])
 console.log(out,site,duration+'s')
 return out
}
async function main(){
 const g=process.argv.slice(2);const groups=g.length?g:Object.keys(shots)
 assert(groups.every(k=>Object.hasOwn(shots,k)))
 const dir=fs.mkdtempSync(path.resolve('replays-'))
 console.log(dir)
 const browser=await chromium.launch({headless:true,channel:'chrome',args:['--hide-scrollbars','--disable-background-timer-throttling','--disable-renderer-backgrounding']})
 try{
  for(const group of groups){
   const sub=path.join(dir,group);fs.mkdirSync(sub)
   const list=[]
   for(const [i,shot] of shots[group].entries())list.push(await record(browser,sub,shot,i))
   fs.writeFileSync(path.join(sub,'clips.txt'),list.map(v=>"file '"+v+"'\n").join(''))
   const out=path.join(dir,group+'.mp4')
   media('ffmpeg',['-loglevel','error','-nostdin','-f','concat','-safe','1','-i',path.join(sub,'clips.txt'),'-c:v','copy','-an','-movflags','+faststart',out])
   const meta=JSON.parse(media('ffprobe',['-v','error','-show_streams','-of','json',out])).streams
   assert.equal(meta.length,1);assert.equal(meta[0].nb_frames,'750');assert.equal(Number(meta[0].duration),30)
   console.log('OK',out,fs.statSync(out).size)
  }
 }finally{await browser.close()}
}
main().catch(e=>{console.error(e);process.exitCode=1})
