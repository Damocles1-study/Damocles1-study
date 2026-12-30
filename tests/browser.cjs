/* Run with Node.js and Playwright, using the local installation of Chrome. */
const {chromium}=require('playwright')
const assert=require('node:assert/strict'),fs=require('node:fs')
const out=process.env.OUTPUT_DIR, base=process.env.SITE||'http://127.0.0.1:8000/'
;(async()=>{
 const browser=await chromium.launch({channel:'chrome'})
 try{
  for(const width of [1440,390,820,320,1050]){
   const ctx=await browser.newContext({viewport:{width,height:width<500?890:1020},hasTouch:width<1024,isMobile:width<1024,locale:'zh-CN',colorScheme:width==1050?'dark':'light'})
   const p=await ctx.newPage(),issues=[]
   p.on('response',r=>{if(r.status()>=400)issues.push(r.status()+': '+r.url())})
   p.on('pageerror',e=>issues.push(e.message))
   const res=await p.goto(base,{waitUntil:'load',timeout:50000})
   assert.equal(res.status(),200)
   assert.equal(await p.locator('.mast a.watch').getAttribute('href'),'in-action.html')
   const offline=p.locator('.mast a.offline')
   assert(await offline.isVisible())
   assert.equal(await offline.getAttribute('href'),'https://github.com/Damocles1-study/Damocles1-study/releases/download/v2026.12-preview.1/Portfolio-Offline-2026.12.zip')
   assert(await offline.evaluate(el=>el.getBoundingClientRect().right<=innerWidth && el.getBoundingClientRect().top<140))
   const cards=p.locator('article.card:visible')
   const project=p.locator('.slide:visible')
   const tabs=p.locator('.switches button')
   assert.equal(await cards.count(),24)
   assert.equal(await tabs.count(),6)
   await p.evaluate(()=>document.fonts.ready)
   const checkFit=async()=>assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth&&![...document.querySelectorAll('button:not([hidden])')].some(e=>e.clientWidth>0&&e.scrollWidth>e.clientWidth+2)),true)
   await checkFit()
   const images=p.locator('.card img')
   await images.evaluateAll(async ims=>{await Promise.all(ims.map(i=>{i.loading='eager';return i.decode()}))})
   const data=await p.locator('.card').evaluateAll(list=>list.map(el=>({src:el.querySelector('img').getAttribute('src'),img:el.querySelector('img').naturalWidth,links:[...el.querySelectorAll('a')].map(a=>a.href)})))
   assert(data.length===24&&data.every(c=>c.img>500&&c.links.every(u=>/^https:\/\/(github\.com\/Damocles1-study\/|damocles1-study.github.io\/|codeload.github.com\/Damocles1-study\/)/.test(u))))
   if(out){
    fs.mkdirSync(out,{recursive:true})
    await p.screenshot({path:out+'/'+width+'.jpg',quality:94})
    fs.writeFileSync(out+'/targets.json',JSON.stringify(data,null,1))
   }
   for(let i=0;i<6;i++){
    await tabs.nth(i).click()
    assert.equal(await project.count(),1)
    await project.locator('img').evaluate(i=>i.decode())
    assert.equal(await project.locator('h2').innerText(),await cards.nth(i).locator('h3').innerText())
    await checkFit()
   }
   await tabs.last().press('ArrowRight')
   assert.equal(await tabs.first().getAttribute('aria-pressed'),'true')
   for(const [cat,n] of Object.entries({review:4,drive:4,study:5,creative:3,tool:4,vision:4})){
    await p.locator('button[data-kind="'+cat+'"]').click()
    assert.equal(await cards.count(),n)
    await checkFit()
   }
   await p.locator('#find').fill('OnNX 取景')
   assert.equal(await cards.count(),1)
   assert.equal(await cards.locator('h3').innerText(),'取景')
   await p.locator('#find').fill('zero_results')
   await p.locator('#empty button').click()
   assert.equal(await cards.count(),24)
   await p.locator('nav a[href="#catalog"]').click()
   await p.reload({waitUntil:'load',timeout:45000})
   assert.equal(new URL(p.url()).hash,'#catalog')
   await checkFit()
   assert.deepEqual(issues,[])
   assert.equal(await p.evaluate(()=>localStorage.length+sessionStorage.length),0)
   console.log(width,'PASS 24 images, 6 slides, 6 filters, search/reset, reload, no storage')
   await ctx.close()
  }
  const ctx=await browser.newContext({javaScriptEnabled:false,viewport:{width:390,height:844}})
  const p=await ctx.newPage()
  await p.goto(base,{waitUntil:'load',timeout:45000})
  assert.equal(await p.locator('article.card:visible').count(),24)
  assert.equal(await p.locator('.switches:visible').count(),0)
  console.log('PASS 24 links with JS disabled')
 }finally{await browser.close()}
})()
