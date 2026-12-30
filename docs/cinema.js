"use strict"
const films = [...document.querySelectorAll("video")]
let requestId = 0
for (const video of films) {
  const original = video.src
  let pending
  async function prepare(time) {
    // 本地简易 HTTP 服务可能不支持 Range。仅在用户点选时间后加载该片段所在的短片。
    if (pending) {await pending; return}
    if (location.protocol === "file:" || video.src.startsWith("blob:")) return
    if (video.readyState >= 1 && video.seekable.length && video.seekable.end(0) > time) return
    if (!pending) pending = fetch(original, {credentials:"omit"}).then(async response => {
      if(!response.ok) throw new Error("无法取回实录")
      const blob = await response.blob()
      video.src = URL.createObjectURL(blob)
      await new Promise((resolve, reject) => {
        video.addEventListener("loadedmetadata", resolve, {once:true})
        video.addEventListener("error",reject,{once:true})
        video.load()
      })
    })
    await pending
  }
  const rows = [...video.closest("section").querySelectorAll("li[data-start]")]
  function mark() {
    const current = rows.filter(row => video.currentTime >= Number(row.dataset.start)).pop()
    for (const row of rows) {
      const move = row.querySelector("button")
      if (row === current && !video.ended) move.setAttribute("aria-current", "time")
      else move.removeAttribute("aria-current")
    }
  }
  video.addEventListener("play", () => {
    for (const other of films) if (other !== video) other.pause()
  })
  video.addEventListener("seeked", mark)
  video.addEventListener("timeupdate", mark)
  video.addEventListener("ended", mark)
  for (const row of rows) {
    const move = row.querySelector("button")
    move.hidden = false
    move.addEventListener("click", async () => {
      const id = ++requestId
      const time = Number(row.dataset.start)
      move.setAttribute("aria-busy", "true")
      try {await prepare(time)} catch {
        pending = null
        video.src = original
      } finally {move.removeAttribute("aria-busy")}
      if (id !== requestId) return
      video.currentTime = time
      video.play().catch(() => {video.focus()})
      const rect = video.getBoundingClientRect()
      if (rect.top < 0 || rect.bottom > innerHeight) video.scrollIntoView({block:"center"})
      mark()
    })
  }
}
