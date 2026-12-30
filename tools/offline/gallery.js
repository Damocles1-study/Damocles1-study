;(() => {
  const one = (q) => document.querySelector(q)
  const modal = one('#photos'),
    photo = one('#currentPhoto')
  let key,
    index = 0,
    start
  function show(i) {
    const { title, images } = records[key]
    index = (i + images.length) % images.length
    const item = images[index]
    photo.src = item.src
    photo.alt = item.alt
    one('#caption').textContent = item.alt
    one('#detailName').textContent = title
    one('#nowAt').textContent = index + 1 + ' / ' + images.length
    one('#raw').href = item.src
    one('#raw').textContent = '原图 ' + item.w + ' × ' + item.h
    one('#dots').replaceChildren(
      ...images.map((img, j) => {
        const b = document.createElement('button')
        b.setAttribute('aria-label', '第 ' + (j + 1) + ' 张　' + img.alt)
        b.title = img.alt
        b.type = 'button'
        b.tabIndex = -1
        b.setAttribute('aria-pressed', String(j === index))
        b.addEventListener('click', () => show(j))
        return b
      }),
    )
  }
  for (const el of document.querySelectorAll('[data-open]')) {
    el.addEventListener('click', (ev) => {
      if (!modal.showModal || ev.ctrlKey || ev.metaKey || ev.shiftKey || ev.altKey) return
      ev.preventDefault()
      key = el.dataset.open
      show(0)
      modal.showModal()
      document.documentElement.classList.add('reading')
      one('#dismiss').focus({ preventScroll: true })
    })
  }
  modal.addEventListener('close', () => document.documentElement.classList.remove('reading'))
  one('#previous').onclick = () => show(index - 1)
  one('#next').onclick = () => show(index + 1)
  one('#dismiss').onclick = () => modal.close()
  modal.addEventListener('keydown', (ev) => {
    if (['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(ev.key)) {
      ev.preventDefault()
      show(
        ev.key === 'ArrowLeft'
          ? index - 1
          : ev.key === 'ArrowRight'
            ? index + 1
            : ev.key === 'Home'
              ? 0
              : records[key].images.length - 1,
      )
    }
  })
  modal.addEventListener('click', (ev) => {
    if (ev.target === modal) {
      const box = modal.getBoundingClientRect()
      if (ev.clientX < box.x || ev.clientX > box.right || ev.clientY < box.y || ev.clientY > box.bottom)
        modal.close()
    }
  })
  photo.addEventListener(
    'touchstart',
    (event) => {
      start = event.touches.length === 1 ? [event.touches[0].clientX, event.touches[0].clientY] : null
    },
    { passive: true },
  )
  photo.addEventListener(
    'touchend',
    (event) => {
      if (!start || !event.changedTouches.length) return
      const dx = event.changedTouches[0].clientX - start[0],
        dy = event.changedTouches[0].clientY - start[1]
      if (Math.abs(dx) > 46 && Math.abs(dx) > Math.abs(dy) * 1.6) show(index + (dx > 0 ? -1 : 1))
      start = null
    },
    { passive: true },
  )
  const openLocal = one('#onlyLocal')
  if (openLocal)
    openLocal.onclick = () => {
      one('#find').value = ''
      one('button[data-kind="offline"]').click()
      one('#catalog').scrollIntoView()
    }
})()
