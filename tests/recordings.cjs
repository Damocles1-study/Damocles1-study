// SITE 指向个人作品集静态网站。实际操作视频保存在 docs/clips。
const {chromium}=require('playwright')
const assert=require('node:assert/strict'),fs=require('node:fs')
;(async()=>{
 const browser=await chromium.launch({channel:'chrome'}),base=process.env.SITE||'http://127.0.0.1:8000/'
 try{
 for(const width of [1440,820,390,320]){
  const ctx=await browser.newContext({locale:'zh-CN',viewport:{width,height:width>640?940:892},isMobile:width<900,hasTouch:width<900,colorScheme:width===820?'dark':'light'})
  const p=await ctx.newPage(),issues=[],bytes=[]
  if (process.env.DEBUG_VIDEO) {
    await p.addInitScript(()=>document.addEventListener('DOMContentLoaded',()=>{for(const v of document.querySelectorAll('video')) for(const n of ['seeking','seeked','pause','play','error','waiting','stalled','loadedmetadata'])v.addEventListener(n,()=>console.log(v.parentElement.parentElement.parentElement.id,n,v.currentTime,v.readyState,v.paused))}))
    p.on('console',ev=>console.log('console:',ev.text().slice(0,140)))
  }
  p.on('pageerror',e=>issues.push(e.message))
  p.on('response',r=>{if(r.status()>=400)issues.push([r.status(),r.url()]);if(r.url().endsWith('.mp4'))bytes.push(r.status())})
  p.setDefaultTimeout(18000)
  const url=base+'in-action.html'
  const response=await p.goto(url,{waitUntil:'load',timeout:45000})
  assert.equal(response.status(),200)
  await p.evaluate(()=>document.fonts.ready)
  assert.equal(await p.locator('ol li a').count(),8)
  assert.equal(await p.locator('video').count(),2)
  assert.equal(bytes.length,0)
  assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
  if(process.env.OUTPUT_DIR){
   fs.mkdirSync(process.env.OUTPUT_DIR,{recursive:true})
   await p.screenshot({path:process.env.OUTPUT_DIR+'/page-'+width+'.jpg',quality:90})
  }
  for(const id of ['vision','review']){
   const s=p.locator('#'+id),v=s.locator('video')
   const indices=width===1440?[2,0,1,3]:[1,3]
   for(const i of indices){
    if(process.env.DEBUG_VIDEO)console.log('CLICK',id,i);await s.locator('button').nth(i).click()
    const goal=[0,8,15,22][i]
    await p.waitForFunction(([id,t])=>{
     const v=document.querySelector('#'+id+' video')
     if(v.error)throw new Error(v.error.message)
     return v.currentTime>t+.12&&v.currentTime<t+5&&!v.paused&&v.readyState>=2
    },[id,goal])
    const video=await v.evaluate(v=>[v.duration,v.videoWidth,v.videoHeight,v.paused])
    assert.deepEqual(video,[30,1280,900,false])
    await s.locator('button[aria-current="time"]').filter({hasText:'00:'+String(goal).padStart(2,'0')}).waitFor({timeout:1800})
    assert.equal(await p.evaluate(()=>[...document.querySelectorAll('video')].filter(v=>!v.paused).length),1)
    await v.evaluate(v=>v.textTracks[0].mode='showing')
    await p.waitForFunction(id=>document.querySelector('#'+id+' video').textTracks[0].cues?.length===8,id)
   }
  }
  assert.deepEqual(issues,[])
  console.log(width,'PASS',bytes.length,'video responses, 2 × 8 captions, seek, controls and no autoplay')
  await ctx.close()
 }
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
