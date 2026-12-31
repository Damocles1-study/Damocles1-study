const pw = require('playwright'),
  fs = require('fs'),
  path = require('path'),
  { pathToFileURL } = require('url'),
  assert = require('node:assert/strict')
// Usage: node tests/offline.cjs <unpacked folder> [--webkit]
if (!process.argv[2]) throw Error('请指定含“打开作品集.html”的解压目录')
const prefix = path.resolve(process.argv[2])
if (!fs.statSync(path.join(prefix, '打开作品集.html')).isFile()) throw Error('缺少首页')
const open = pathToFileURL(path.join(prefix, '打开作品集.html')).href
const ext = new URL(open),
  target = (s) => new URL(s, ext).href
async function test(type, width) {
  const browser = await pw[type].launch(
    type === 'chromium' ? { channel: 'chrome', args: ['--disable-background-networking'] } : {},
  )
  const data = { type, width, checked: new Date(), actions: [], fail: [], network: [], errors: [] }
  const info = (k, d = true) => data.actions.push({ k, d })
  const run = async (k, fn) => {
    try {
      const res = await fn()
      info(k, res)
      console.log(type, width, k, 'ok', JSON.stringify(res ?? true).slice(0, 85))
    } catch (e) {
      data.fail.push({ k, message: e.message.slice(0, 525) })
      console.log(type, width, k, 'FAIL', e.message.slice(0, 188))
    }
  }

  try {
    const ctx = await browser.newContext({
      viewport: { width, height: width < 600 ? 860 : 954 },
      hasTouch: width <= 900,
      isMobile: width < 800,
      offline: type === 'chromium',
      acceptDownloads: false,
      serviceWorkers: 'block',
      locale: 'zh-CN',
      deviceScaleFactor: 1,
    })
    ctx.setDefaultTimeout(4800)
    await ctx.route(/^https?:\/\//, (r) => r.abort('blockedbyclient'))
    ctx.on('request', (r) => {
      if (/^https?:/.test(r.url())) data.network.push(r.url().slice(0, 120))
    })
    ctx.on('page', (p) => {
      p.on('pageerror', (e) => data.errors.push(e.message.slice(0, 154)))
      p.on('console', (m) => {
        if (m.type() === 'error')
          data.errors.push(p.url().split('/').slice(-2).join('/') + ' ' + m.text().slice(0, 200))
      })
      p.on('requestfailed', (r) => {
        if (!/ABORTED|cancelled/i.test(r.failure()?.errorText || ''))
          data.errors.push(r.url().split('/').pop().slice(0, 35) + ':' + r.failure()?.errorText)
      })
    })
    const portal = await ctx.newPage()
    await portal.goto(open, { waitUntil: 'load' })
    const boxes = await portal
      .locator('.card')
      .evaluateAll((items) =>
        Object.fromEntries(
          items
            .filter((v) => v.dataset.local === '1')
            .map((t) => [t.dataset.slug, t.querySelector('a.trial').href]),
        ),
      )
    assert.equal(Object.keys(boxes).length, 11)
    const ink = async (p) => p.locator('body').innerText()
    const fit = async (p) => {
      const z = await p.evaluate(() => [
        document.documentElement.scrollWidth,
        document.documentElement.clientWidth,
      ])
      assert.ok(z[0] <= z[1] + 1, 'scroll ' + z)
    }
    const change = async (p, selector, v) =>
      p.locator(selector).evaluate((x, v) => {
        x.value = v
        x.dispatchEvent(new Event('input', { bubbles: true }))
        x.dispatchEvent(new Event('change', { bubbles: true }))
      }, String(v))
    const ready = async (p) => {
      await p.evaluate(() => document.fonts.ready)
      await p.waitForTimeout(170)
    }
    {
      await run('目录与检索', async () => {
        assert.equal(await portal.locator('.card').count(), 25)
        assert.equal(await portal.locator('a[href*="Portfolio-Offline-"]').count(), 0)
        assert.equal(await portal.locator('#onlyLocal').innerText(), '11 项可离线操作')
        assert.match(await portal.innerText('.tour'), /116 张运行截图/)
        await fit(portal)
        for (const [id, n] of Object.entries({
          offline: 11,
          vision: 4,
          creative: 4,
          tool: 4,
          drive: 4,
          review: 4,
          study: 5,
          all: 25,
        })) {
          await portal.locator('button[data-kind="' + id + '"]').click()
          assert.equal(await portal.locator('.card:visible').count(), n)
          await fit(portal)
        }
        await portal.fill('#find', 'ONNX')
        assert.ok((await portal.locator('.card:visible').count()) >= 2)
        await portal.fill('#find', 'unmatched___')
        assert.equal(await portal.locator('.card:visible').count(), 0)
        await portal.locator('#empty button').click()
        await portal.locator('#onlyLocal').click()
        assert.equal(await portal.locator('.card:visible').count(), 11)
        const project = portal.locator('#project-crossdraft')
        for (const query of ['顺路', 'On My Way', '借来的红']) {
          await portal.fill('#find', query)
          assert.ok(await project.isVisible())
        }
        const direct = project.locator('a[href="apps/crossdraft/on-my-way/index.html"]')
        const [companion] = await Promise.all([ctx.waitForEvent('page'), direct.click()])
        try {
          await companion.waitForURL(target('apps/crossdraft/on-my-way/index.html'))
          assert.equal(await companion.locator('main details').count(), 16)
          await fit(companion)
        } finally {
          await companion.close()
        }
        await portal.fill('#find', '')
        await portal.locator('button[data-kind="all"]').click()
        await portal.fill('#find', '美学前端视觉研究')
        const related = await portal.locator('.card:visible').evaluateAll((cards) =>
          cards.map((card) => card.dataset.slug).sort(),
        )
        assert.deepEqual(related, ['crossdraft', 'fieldpost'])
        await portal.fill('#find', '')
        for (let i = 1; i <= 6; i++) {
          await portal.locator('#select-' + (i - 1)).click()
          assert.equal(await portal.locator('.slide:visible').count(), 1)
          await fit(portal)
        }
        await portal.locator('#select-0').click()
        await portal.evaluate(() =>
          document.querySelectorAll('.card img').forEach((i) => (i.loading = 'eager')),
        )
        await portal.locator('.card img').evaluateAll((ims) => Promise.all(ims.map((i) => i.decode())))
        return '25 张预览，八种筛选，六张精选'
      })
      await run('逐图浏览', async () => {
        const keys = await portal.locator('.card').evaluateAll((els) => els.map((e) => e.dataset.slug))
        const count = new Set()
        for (const key of keys) {
          const pic = portal.locator('#project-' + key + ' .frame')
          await pic.evaluate((x) => x.scrollIntoView({ block: 'center', behavior: 'instant' }))
          await pic.click()
          assert.equal(await portal.locator('dialog[open]').count(), 1)
          const n = await portal.evaluate((k) => records[k].images.length, key)
          for (let i = 0; i < n; i++) {
            const dim = await portal.evaluate(
              async ([k, i]) => {
                const f = records[k].images[i],
                  im = document.querySelector('#currentPhoto')
                await im.decode()
                const rc = im.getBoundingClientRect(),
                  d = document.querySelector('dialog')
                return [
                  im.getAttribute('src') === f.src &&
                    im.naturalWidth === f.w &&
                    im.naturalHeight === f.h &&
                    im.alt === f.alt,
                  d.scrollWidth <= d.clientWidth + 1,
                  rc.width > 70 && rc.height > 64,
                  document.querySelector('#caption').textContent === f.alt,
                  f.src,
                  d.clientWidth,
                  d.scrollWidth,
                ]
              },
              [key, i],
            )
            assert.ok(dim.slice(0, 4).every(Boolean), dim.join('/'))
            count.add(dim[4])
            await portal.keyboard.press('ArrowRight')
          }
          assert.equal(await portal.locator('#nowAt').innerText(), '1 / ' + n)
          await portal.keyboard.press('ArrowLeft')
          assert.equal(await portal.locator('#nowAt').innerText(), n + ' / ' + n)
          await portal.keyboard.press('Escape')
          await portal.locator('dialog').waitFor({ state: 'hidden' })
        }
        assert.equal(count.size, 116)
        assert.equal(await portal.evaluate(() => records.crossdraft.images.length), 5)
        if (width <= 900) {
          await portal.locator('#project-microsight .frame').tap()
          await portal.locator('#currentPhoto').evaluate((i) => {
            const fire = (name, x) => {
              const e = new Event(name, { bubbles: true })
              Object.defineProperties(e, {
                touches: { value: name === 'touchend' ? [] : [{ clientX: x, clientY: 200 }] },
                changedTouches: { value: [{ clientX: x, clientY: 200 }] },
              })
              i.dispatchEvent(e)
            }
            fire('touchstart', 256)
            fire('touchend', 70)
          })
          assert.equal(await portal.locator('#nowAt').innerText(), '2 / 7')
          await portal.locator('#previous').tap()
          assert.equal(await portal.locator('#nowAt').innerText(), '1 / 7')
          await portal.locator('#dismiss').tap()
        }
        return count.size
      })
      await run('实录与字幕', async () => {
        const p = await ctx.newPage()
        try {
          await p.goto(target('site/in-action.html'))
          await ready(p)
          await fit(p)
          const lengths = []
          for (const id of ['vision', 'review', 'drive']) {
            const v = p.locator('#' + id + ' video')
            await v.scrollIntoViewIfNeeded()
            const state = await v.evaluate(async (e) => {
              e.muted = true
              await e.play()
              const time = Date.now()
              while (e.currentTime < 0.16 && Date.now() - time < 4200)
                await new Promise((r) => setTimeout(r, 75))
              e.pause()
              return [
                e.duration,
                e.currentTime,
                e.videoWidth,
                e.videoHeight,
                e.textTracks.length,
                e.textTracks[0]?.cues?.length || 0,
              ]
            })
            const [duration, t, w, h, q, cues] = state
            lengths.push(state)
            assert.ok(duration > 14 && w >= 1180 && h >= 800 && t >= 0.15, state.join('/'))
            if (id !== 'drive') {
              assert.equal(q, 1)
              assert.equal(cues, 8)
              for (const li of await p.locator('#' + id + ' li[data-start]').all()) {
                const when = Number(await li.getAttribute('data-start'))
                await li.locator('button').click()
                await p.waitForFunction(
                  ({ id, when }) => {
                    const e = document.querySelector('#' + id + ' video')
                    return (
                      !e.paused &&
                      e.currentTime >= when &&
                      e.currentTime < when + 3 &&
                      e.textTracks[0]?.activeCues?.length > 0
                    )
                  },
                  { id, when },
                )
                await v.evaluate((e) => e.pause())
              }
            }
          }
          return lengths
        } finally {
          await p.close()
        }
      })
    }

    {
      async function action(key, fn, url = boxes[key]) {
        await run(key, async () => {
          let p
          if (boxes[key] && key !== 'qishan') {
            const fresh = ctx.waitForEvent('page')
            await portal.locator('#project-' + key + ' a.trial').click()
            p = await fresh
            await p.waitForURL(url, { timeout: 8000 })
          } else {
            p = await ctx.newPage()
            await p.goto(url)
          }
          try {
            await p.waitForLoadState('load')
            await ready(p)
            await fit(p)
            const answer = await fn(p)
            await ready(p)
            await fit(p)
            return answer
          } finally {
            await p.close()
          }
        })
      }
      await action('pcb-microvia', async (p) => {
        await p.locator('#zero').click()
        await p.locator('#addRays').uncheck({ force: true })
        assert.match(await p.innerText('#firstPeak'), /0\.119/)
        await p.locator('#middle').click()
        assert.match(await p.innerText('#firstPeak'), /2\.219/)
        await p.locator('#zero').click()
        await p.locator('#addRays').check({ force: true })
        const text = await p.innerText('#logic')
        assert.ok(text.includes('96') && text.includes('2.214'), text)
        return text
      })
      await action(
        '微孔补查',
        async (p) => {
          assert.equal(await p.innerText('#miss'), '14')
          await p.locator('[data-t="40"]').click()
          assert.equal(await p.innerText('#miss'), '38')
          assert.match(await p.innerText('#breakdown'), /0\/139/)
          await p.locator('[data-t="25"]').click()
          assert.match(await p.innerText('#breakdown'), /34\/139/)
          return '14 → 38 → 14'
        },
        target('apps/pcb-microvia/threshold/index.html#sample=2&limit=25'),
      )
      await action('microsight', async (p) => {
        await p.getByText('02　旋转', { exact: true }).click()
        await p.waitForURL(/#rotation/)
        await p.getByText('整板与预测', { exact: true }).click()
        const t = await ink(p)
        assert.match(t, /复核/)
        assert.equal(await p.locator('canvas').count(), 2)
        return t.slice(0, 65)
      })
      await action(
        '第二束光',
        async (p) => {
          const old = await ink(p)
          await p.locator('#neighbor').click()
          assert.notEqual(await ink(p), old)
          const z = await p.innerText('#neighbor')
          return z
        },
        target('apps/microsight/second-light/index.html#board-07'),
      )
      await action('qujing-vision', async (p) => {
        assert.match(await p.innerText('#counts'), /90\s*\/\s*112/)
        assert.match(await p.innerText('#result'), /11 命中/)
        assert.match(await p.innerText('#labelInfo'), /17 个车体投影/)
        const orig = await p.innerText('#counts')
        await ready(p)
        const shot = async () => {
          if (type === 'webkit') return // Playwright 的 WebKit 截图会临时注入内联样式，此处保留站点 CSP 并核对检测数。
          const clip = await p.locator('#output').evaluate((c) => {
            c.scrollIntoView({ behavior: 'instant', block: 'center' })
            const r = c.getBoundingClientRect()
            return {
              x: Math.ceil(r.left) + 3,
              y: Math.ceil(r.top) + 3,
              width: Math.floor(r.width) - 7,
              height: Math.floor(r.height) - 7,
            }
          })
          await p.waitForTimeout(140)
          return p.screenshot({ caret: 'initial', clip })
        }
        const initial = await shot()
        if (initial) assert.ok(initial.length > 6200, String(initial.length))
        await change(p, '#score', 98)
        assert.notEqual(await p.innerText('#counts'), orig)
        await ready(p)
        const strict = await shot()
        if (initial) assert.ok(!strict.equals(initial), '检测框在高低门槛下应可区分')
        await p.locator('#reset').click()
        assert.equal(await p.innerText('#counts'), orig)
        await ready(p)
        const restored = await shot()
        if (initial) assert.ok(initial.equals(restored), '重置后同帧应恢复初始外观')
        return orig.replace(/\s+/g, ' ')
      })
      await action(
        '导出误差',
        async (p) => {
          assert.equal(await p.innerText('#pass'), '24')
          await p.locator('[data-limit="0.00001"]').click()
          assert.equal(await p.innerText('#pass'), '22')
          assert.match(await p.innerText('#summary'), /3、21/)
          return '24 → 22，未通过第 3、21 行'
        },
        target('apps/qujing-vision/transfer/model.html#transfer'),
      )
      await action(
        '车流调度',
        async (p) => {
          await p.waitForSelector('#road[aria-busy="false"]', { timeout: 12000 })
          const old = await p.locator('#rPos').inputValue()
          await p.locator('#rFrame').click()
          assert.equal(Number(await p.locator('#rPos').inputValue()), (Number(old) + 1) % 92)
          return '手动推进一帧'
        },
        target('apps/qujing-vision/road.html#fault'),
      )
      await action('qishan', async (p) => {
        const field = p.locator('#roomCmd')
        if ((await p.locator('#roomCase').inputValue()) !== 'proxy')
          await p.locator('#roomCase').selectOption('proxy')
        const exercise = async (line) => {
          await field.fill(line)
          await field.press('Enter')
        }
        await exercise('curl http://line.test/latest')
        assert.match(await p.innerText('#roomOutput'), /502/)
        await exercise('ssh ops@edge-07')
        if ((await p.innerText('#roomPrompt')).includes('确认')) await exercise('yes')
        await exercise('cat /etc/proxy.conf')
        await exercise('ss -lnt')
        const log = await p.innerText('#roomOutput')
        assert.ok(log.includes('8080') && log.includes('8181'), log.slice(-135))
        assert.equal(await p.evaluate(() => localStorage.length), 0)
        await p.reload()
        await ready(p)
        assert.ok(!(await p.innerText('#roomOutput')).includes('/etc/proxy.conf'))
        return '模拟 502，8080 和 8181，刷新清空'
      })
      await action('studymate-search', async (p) => {
        await p.locator('#bench-tab').click()
        await p.locator('#bench-page').waitFor({ state: 'visible' })
        const t = await ink(p)
        assert.match(t, /83\.3%/)
        assert.match(t, /5\s*\/\s*6/)
        await p.locator('#find-tab').click()
        await p.locator('#search-page').waitFor({ state: 'visible' })
        await p.getByText('试试拒答', { exact: true }).click()
        return '示例检索统计与拒答'
      })
      await action('frame-queue-lab', async (p) => {
        await p.locator('#all').click()
        const sum = await p
          .locator('#grid .totals b')
          .evaluateAll((el) => el.reduce((s, a) => s + Number(a.textContent), 0))
        assert.equal(sum, 200)
        return sum
      })
      await action('kaoyan-408', async (p) => {
        await p.locator('#fill').click()
        assert.equal(await p.locator('.slotc.filled').count(), 5)
        await p.locator('#deq').click()
        assert.equal(await p.locator('.slotc.filled').count(), 4)
        await p.locator('#enq').click()
        assert.equal(await p.locator('.slotc.filled').count(), 5)
        return '5 → 4 → 5'
      })
      await action('shouqi', async (p) => {
        await p.locator('#resolve').click()
        assert.equal(await p.locator('[data-view="unmatched"]').getAttribute('aria-pressed'), 'true')
        const list = await p.innerText('#list')
        assert.ok(list.length >= 8)
        await p.locator('[data-view="missing"]').click()
        assert.equal(await p.locator('#list .entry').count(), 1)
        return '待认领切换至一人缺交'
      })
      await action('crossdraft', async (p) => {
        const book = target('apps/crossdraft/index.html')
        const notes = target('apps/crossdraft/on-my-way/index.html')
        const pages = target('apps/crossdraft/on-my-way/book.html')
        const red = target('apps/crossdraft/art/red.jpg')
        const click = async (selector) => {
          const control = p.locator(selector)
          if (width < 800) await control.tap()
          else await control.click()
        }
        const decode = async (selector) =>
          p.locator(selector).evaluateAll(async (images) => {
            await Promise.all(
              images.map((img) => {
                img.loading = 'eager'
                return img.decode()
              }),
            )
            return images.map((img) => img.src)
          })

        assert.equal(p.url(), book + '#page=4&cut=56')
        assert.equal(await p.textContent('#work'), '盐场')
        assert.equal((await decode('#pair img')).length, 2)
        assert.equal(await p.inputValue('#split'), '56')
        await click('#pm')
        assert.equal(await p.inputValue('#split'), '0')
        await click('#both')
        await p.locator('#split').press('ArrowLeft')
        assert.equal(await p.inputValue('#split'), '49')
        await click('#lang')
        assert.equal(await p.textContent('#work'), 'Salt Pans')
        await click('#next')
        assert.equal(await p.textContent('#work'), 'First Crossing')
        await click('#openArt')
        await click('#zoom')
        assert.equal(await p.getAttribute('#zoom', 'aria-pressed'), 'true')
        await p.keyboard.press('Escape')
        await click('#previous')
        assert.equal(await p.inputValue('#split'), '49')
        await click('#menu')
        assert.equal(await p.locator('#catalogue button').count(), 9)
        const preview = await decode('#catalogue img')
        assert.equal(preview.length, 10)
        assert.ok(preview.includes(red))
        await click('#catalogue [data-n="6"]')
        assert.equal((await decode('#openArt img'))[0], target('apps/crossdraft/art/section-en.png'))
        await click('#lang')
        assert.equal((await decode('#openArt img'))[0], target('apps/crossdraft/art/section-zh.png'))
        await click('#menu')
        await click('#companion')
        await p.waitForURL(notes)
        await fit(p)
        assert.equal(await p.locator('main details').count(), 16)
        const pictures = await decode('main img')
        assert.equal(pictures.length, 8)
        assert.equal(new Set(pictures).size, 7)
        assert.equal(pictures[1], red)
        assert.equal(pictures[6], pictures[7])
        await click('#on-the-line details:first-of-type summary')
        await click('#on-the-line details[lang="en"] summary')
        assert.equal(await p.locator('#on-the-line details[open]').count(), 2)
        await click('header a[href="book.html"]')
        await p.waitForURL(pages)
        assert.deepEqual(await decode('figure img'), pictures)
        await click('#p1 a[href="#p2"]')
        await p.waitForURL(pages + '#p2')
        await click('#p2 .page-link')
        await p.waitForURL(notes + '#borrowed-red')
        await click('footer a[href="book.html#long"]')
        await p.waitForURL(pages + '#long')
        await p.locator('.to-book').waitFor({ state: 'visible' })
        assert.equal(await p.locator('section nav:visible').count(), 0)
        assert.equal(await p.locator('figure:visible').count(), 8)
        await fit(p)
        await click('footer a[href="#p1"]')
        await p.waitForURL(pages + '#p1')
        await click('header a[href="../index.html"]')
        await p.waitForURL(book)
        assert.equal(await p.textContent('#work'), '过堂风')
        return '盐场晨暮、放大与双语图解，主册 9 页，配册 16 则画记、8 页和长图'
      })
      await action('hinge-lab', async (p) => {
        const prev = await ink(p)
        await p
          .getByText(/摊开路线图/)
          .first()
          .click()
        await ready(p)
        assert.notEqual(await ink(p), prev)
        assert.match(await ink(p), /X|关门/)
        return p.url().split('#').pop().slice(-12)
      })
      await action('stopline-junction', async (p) => {
        const html = await ink(p)
        assert.equal(/WebGL.*不可用/.test(html), false)
        const gl = await p
          .locator('canvas')
          .evaluateAll((all) => all.map((c) => [c.width, c.height]).filter(([w, h]) => w > 200 && h > 95))
        assert.ok(gl.length, JSON.stringify(gl))
        await p.locator('#jumpClear').click()
        assert.match(await ink(p), /16.55/)
        return gl
      })
    }

    assert.equal(data.network.length, 0, JSON.stringify(data.network).slice(0, 160))
    assert.equal(data.errors.length, 0, JSON.stringify(data.errors).slice(0, 165))
    if (data.fail.length) process.exitCode = 1
  } finally {
    await browser.close()
  }
}
;(async () => {
  const engines = process.argv.includes('--webkit') ? ['chromium', 'webkit'] : ['chromium']
  for (const type of engines) {
    for (const width of [1320, 390]) {
      try {
        await test(type, width)
      } catch (error) {
        console.error(type, width, error.message.slice(0, 300))
        process.exitCode = 1
      }
    }
  }
})()
