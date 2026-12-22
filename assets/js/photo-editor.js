// Imported only for an authenticated owner. Every write is authorized again on the server.
export function mount(entries, photos, en) {
  const t = (vi, english) => en ? english : vi
  const host = document.createElement('div')
  host.id = 'photo-tools'
  const root = host.attachShadow({mode:'open'})
  root.innerHTML = '<link rel="stylesheet">' +
    '<div class="dock"><button id="mode" aria-pressed="false"></button><button id="undo" hidden></button></div>' +
    '<dialog aria-labelledby="title"><form>' +
    '<header><h2 id="title"></h2><button type="button" id="close">×</button></header>' +
    '<fieldset><div class="stage"><canvas tabindex="0"></canvas></div>' +
    '<div class="bar"><button type="button" id="replace"></button><input hidden type="file" accept="image/jpeg,image/png,image/webp,image/avif">' +
    '<select id="ratio"><option value="0"></option><option value="frame"></option><option>1:1</option><option>4:5</option><option>3:2</option><option>16:9</option></select></div>' +
    '<label class="zoom"><span></span><input id="zoom" type="range" min="100" max="300" value="100"><output>100%</output></label>' +
    '<div class="captions"><label><span></span><textarea rows="2" id="alt" maxlength="240" lang="vi"></textarea></label>' +
    '<label><span></span><textarea rows="2" id="altEn" maxlength="240" lang="en"></textarea></label></div>' +
    '<label class="scope"><input type="checkbox" id="shared"><span></span></label>' +
    '<p role="status"></p><footer><button type="button" id="restore"></button><button id="save"></button></footer>' +
    '</fieldset></form></dialog>'
  root.querySelector('link').href = '/assets/css/photo-editor.css' + new URL(import.meta.url).search
  document.body.append(host)
  const q = selector => root.querySelector(selector)
  const mode = q('#mode'), undo = q('#undo'), dialog = q('dialog'), canvas = q('canvas')
  const ratio = q('#ratio'), zoom = q('#zoom'), shared = q('#shared'), file = q('input[type=file]')
  const status = q('[role=status]'), restore = q('#restore'), save = q('#save')
  const fields = ['alt','altEn']
  const edit = t('Sửa ảnh','Edit photos')
  const hint = t('Kéo ảnh hoặc dùng phím mũi tên để căn khung.','Drag the photo or use arrow keys to frame it.')
  mode.textContent = edit
  undo.textContent = t('Hoàn tác','Undo')
  q('#title').textContent = t('Chỉnh ảnh','Edit photo')
  q('#close').setAttribute('aria-label', t('Đóng','Close'))
  q('#replace').textContent = t('Thay ảnh','Replace photo')
  ratio.setAttribute('aria-label', t('Tỉ lệ ảnh','Aspect ratio'))
  ratio.options[0].text = t('Tỉ lệ gốc','Original ratio')
  ratio.options[1].text = t('Vừa khung','Fit frame')
  q('.zoom span').textContent = t('Phóng to','Zoom')
  q('label:has(#alt) span').textContent = t('Chú thích tiếng Việt','Vietnamese caption')
  q('label:has(#altEn) span').textContent = t('Chú thích tiếng Anh','English caption')
  q('.scope span').textContent = t('Áp dụng cả ở những nơi dùng chung ảnh, trừ nơi đã sửa riêng.',
    'Apply wherever this photo is shared, except locations with their own edits.')
  restore.textContent = t('Gỡ bản sửa','Remove edit')
  save.textContent = t('Lưu công khai','Publish changes')
  canvas.setAttribute('aria-label', hint)
  const generic = t('Chưa lưu được ảnh. Vui lòng thử lại.','Could not save. Please try again.')
  const stale = t('Ảnh đã đổi ở tab khác. Tải lại trang để xem bản mới.','This photo has changed. Reload to see the latest version.')
  let editing = false, busy = false, item, image, replacing, frame, offset, drag, loadId = 0
  const historyKey = 'hr-photo-undo:' + location.pathname
  let last
  try { last = JSON.parse(sessionStorage.getItem(historyKey)) } catch {}
  const canUndo = last && JSON.stringify(photos[last.key] || null) === JSON.stringify(last.previous)
  undo.hidden = !canUndo

  function select(on) {
    editing = on
    mode.setAttribute('aria-pressed', String(on))
    undo.hidden = on || !canUndo
    mode.textContent = on ? t('Xong · Chọn ảnh để sửa','Done · Select a photo') : edit
    document.documentElement.toggleAttribute('data-picking-photo', on)
    if (on) refreshTargets()
    else document.querySelectorAll('[data-pick-photo]').forEach(img => {
      if (img.dataset.pickPhoto === '') img.removeAttribute('tabindex')
      else img.setAttribute('tabindex', img.dataset.pickPhoto)
      delete img.dataset.pickPhoto
    })
  }
  function refreshTargets() {
    for (const img of document.querySelectorAll('main img:not([data-pick-photo])')) {
      if (!entries.has(img) || img.closest('[hidden],[data-private="1"],dialog')) continue
      img.dataset.pickPhoto = img.getAttribute('tabindex') || ''
      img.tabIndex = 0
    }
  }
  mode.onclick = () => select(!editing)
  document.addEventListener('load', event => {
    if (editing && event.target.matches?.('main img')) refreshTargets()
  }, true)
  function choose(event, img) {
    if (!img || !entries.has(img) || img.closest('[data-private="1"],dialog')) return
    event.preventDefault()
    event.stopImmediatePropagation()
    item = entries.get(img)
    frame = img.clientWidth / img.clientHeight || 1
    file.value = ''
    shared.checked = false
    shared.disabled = !!photos[item.keys.local]?.url
    q('.scope').hidden = shared.disabled
    const caption = img.closest('figure,.photo-captioned')?.querySelector('figcaption,.credit span')
    for (const field of fields) {
      const value = photos[item.keys.local]?.[field] || (!shared.disabled && photos[item.keys.shared]?.[field])
      q('#' + field).value = value || (field === (en ? 'altEn' : 'alt') ? caption?.textContent.trim() || img.alt : '')
    }
    dialog.showModal()
    load(item.visible)
  }
  window.addEventListener('click', event => {
    if (!editing || dialog.open || event.target === host || event.target.closest('header,nav,dialog,.photo-info')) return
    if (!event.target.closest('main')) return
    const img = document.elementsFromPoint(event.clientX,event.clientY).find(el => entries.has(el)) ||
      event.target.closest('main .hero')?.querySelector('#heroimg')
    choose(event, img)
  }, true)
  window.addEventListener('keydown', event => {
    if (!editing || dialog.open) return
    if (event.key === 'Escape') select(false)
    if (event.key === 'Enter' || event.key === ' ') choose(event, event.target)
  }, true)

  function key() { return shared.checked ? item.keys.shared : item.keys.local }
  function changed() { return replacing || zoom.value !== '100' || ratio.value !== '0' }
  function update() {
    restore.hidden = !photos[key()]
    save.disabled = !image || busy
    q('output').textContent = zoom.value + '%'
  }
  shared.onchange = update
  q('#replace').onclick = () => file.click()
  file.onchange = () => {
    if (file.files[0]) load(file.files[0])
    file.value = ''
  }
  dialog.onpaste = event => {
    const blob = event.clipboardData.files[0]
    if (!busy && blob?.type.startsWith('image/')) { event.preventDefault(); load(blob) }
  }
  dialog.oncancel = event => { if (busy) event.preventDefault() }
  q('#close').onclick = () => { if (!busy) dialog.close() }
  dialog.onclose = () => {
    loadId++
    image = drag = null
    canvas.width = canvas.height = 1
  }
  async function load(source) {
    const id = ++loadId
    image = drag = null
    replacing = typeof source !== 'string'
    status.textContent = t('Đang mở ảnh…','Opening photo…')
    canvas.width = canvas.height = 1
    update()
    let objectURL
    try {
      let blob = source
      if (!replacing) {
        // A private album must never be republished from a privileged preview.
        const res = await fetch(source, {credentials:'omit', mode:'same-origin', redirect:'error'})
        if (!res.ok) throw Error()
        blob = await res.blob()
      }
      if (!/^image\/(jpeg|webp|png|avif)$/i.test(blob.type) || blob.size > 30 * 1024 * 1024) throw Error()
      const photo = new Image()
      photo.src = objectURL = URL.createObjectURL(blob)
      await photo.decode()
      if (id !== loadId) return
      image = photo
      if (replacing) fields.forEach(field => { q('#'+field).value = '' })
      ratio.value = '0'
      zoom.value = 100
      offset = {x:.5,y:.5}
      status.textContent = hint
      draw()
    } catch {
      if (id === loadId) status.textContent = t('Chọn ảnh JPG, PNG, WebP hoặc AVIF công khai dưới 30 MB.',
        'Choose a public JPG, PNG, WebP or AVIF under 30 MB.')
    } finally { if (objectURL) URL.revokeObjectURL(objectURL) }
  }

  function draw() {
    if (!image) return
    const w = image.naturalWidth, h = image.naturalHeight
    const [a,b] = ratio.value.split(':').map(Number)
    const aspect = ratio.value === 'frame' ? frame : (a/b || w/h)
    const width = Math.min(w, h * aspect) * 100 / zoom.value
    const height = width / aspect
    const size = Math.min(1, 1280 / Math.max(width,height))
    canvas.width = Math.max(1,Math.round(width * size))
    canvas.height = Math.max(1,Math.round(height * size))
    const ctx = canvas.getContext('2d')
    ctx.imageSmoothingQuality = 'high'
    ctx.fillStyle = '#fff'
    ctx.fillRect(0,0,canvas.width,canvas.height)
    ctx.drawImage(image,(w-width)*offset.x,(h-height)*offset.y,width,height,0,0,canvas.width,canvas.height)
    canvas.dataset.movable = String(width < w || height < h)
    update()
  }
  ratio.onchange = zoom.oninput = draw
  const clamp = value => Math.max(0,Math.min(value,1))
  canvas.onpointerdown = event => {
    if (!image || busy) return
    canvas.setPointerCapture(event.pointerId)
    const scale = Math.min(image.naturalWidth/canvas.width,image.naturalHeight/canvas.height)*100/zoom.value
    drag = {x:event.clientX, y:event.clientY, start:offset,
      dx:canvas.clientWidth*(image.naturalWidth/(canvas.width*scale)-1),
      dy:canvas.clientHeight*(image.naturalHeight/(canvas.height*scale)-1)}
  }
  canvas.onpointermove = event => {
    if (!drag || busy) return
    offset = {x:drag.dx > 1 ? clamp(drag.start.x-(event.clientX-drag.x)/drag.dx) : .5,
              y:drag.dy > 1 ? clamp(drag.start.y-(event.clientY-drag.y)/drag.dy) : .5}
    draw()
  }
  canvas.onlostpointercapture = () => { drag = null }
  canvas.onkeydown = event => {
    if (!image || busy || !['ArrowLeft','ArrowRight','ArrowUp','ArrowDown'].includes(event.key)) return
    event.preventDefault()
    const [axis, step] = {ArrowLeft:['x',-.04],ArrowRight:['x',.04],ArrowUp:['y',-.04],ArrowDown:['y',.04]}[event.key]
    offset[axis] = clamp(offset[axis] + step)
    draw()
  }

  async function upload() {
    const blob = await new Promise(resolve => canvas.toBlob(resolve,'image/jpeg',.91))
    if (!blob || blob.size > 1500000) throw Error(t('Ảnh quá lớn. Hãy cắt khung nhỏ hơn.','Photo is too large. Try a smaller crop.'))
    const data = new FormData()
    data.append('file',blob,'photo.jpg')
    data.append('webFile',blob,'photo.jpg')
    data.append('category','giao-dien')
    data.append('preferWebUrl','1')
    const res = await fetch('/api/admin/media',{method:'POST',body:data})
    if (!res.ok) throw Error(generic)
    const {url} = await res.json()
    if (!url) throw Error(generic)
    return url
  }
  async function publish(action) {
    if (busy || (action === 'save' && !image)) return
    busy = q('fieldset').disabled = undo.disabled = q('#close').disabled = true
    status.textContent = t('Đang lưu…','Saving…')
    const target = action === 'undo' ? last.key : key()
    const previous = action === 'undo' ? last.previous : photos[target] || null
    let next = action === 'undo' ? last.next : null
    try {
      if (action === 'save') {
        next = {...previous,alt:q('#alt').value.trim(),altEn:q('#altEn').value.trim()}
        if (changed()) next.url = await upload()
        if (!next.url && !next.alt && !next.altEn) next = null
      }
      const res = await fetch('/api/admin/visuals',{method:'PATCH',headers:{'Content-Type':'application/json'},
        body:JSON.stringify({key:target,previous,next})})
      if (!res.ok) throw Error(res.status === 409 ? stale : generic)
      const {photo} = await res.json()
      try {
        if (action === 'undo') sessionStorage.removeItem(historyKey)
        else sessionStorage.setItem(historyKey, JSON.stringify({key:target,previous:photo,next:previous}))
      } catch {}
      location.reload()
    } catch (err) {
      const message = err.name === 'Error' ? err.message : generic
      if (dialog.open) status.textContent = message
      else undo.textContent = message
      busy = q('fieldset').disabled = undo.disabled = q('#close').disabled = false
    }
  }
  q('form').onsubmit = event => { event.preventDefault(); publish('save') }
  restore.onclick = () => publish('restore')
  undo.onclick = () => publish('undo')
}
