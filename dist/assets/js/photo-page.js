const revision = new URL(import.meta.url).search
const { photoKeys, effectivePhoto, photoSource } = await import('./photo-keys.js' + revision)

const photos = JSON.parse(document.getElementById('rise-visuals')?.textContent || '{}')
const owner = document.querySelector('script[data-photo-editor]')
const en = document.documentElement.lang === 'en'
const entries = new WeakMap()

function project() {
  const counts = new Map()
  for (const img of document.querySelectorAll('main img')) {
    const src = img.getAttribute('src')
    if (!src) continue
    const original = img.dataset.photoOriginal || (img.dataset.originalPhoto && '/assets/rise/img/' + img.dataset.originalPhoto + '.webp')
    const old = entries.get(img)
    let source = old?.visible === src ? old.source : original || src
    const slot = img.dataset.risePhoto
    let index = counts.get(photoSource(source)) || 0
    let keys = photoKeys(source, slot, location.pathname, index)
    let change = effectivePhoto(photos, keys, en)
    // A dynamic event cover may have replaced a template's placeholder.
    if (source !== src && change?.url !== src) {
      source = src
      index = counts.get(photoSource(source)) || 0
      keys = photoKeys(source, slot, location.pathname, index)
      change = effectivePhoto(photos, keys, en)
    }
    counts.set(photoSource(source), index + 1)
    const gallery = source.startsWith('/api/community?')
    if (!keys || (gallery && !img.closest('[data-record]')) || img.closest('dialog,[data-private="1"],.avatar,.ops,[data-member-avatar]')) {
      entries.delete(img)
      continue
    }
    entries.set(img, { keys, source, visible: change?.url || src })
    if (!change) continue
    if (change.url) {
      if (gallery) img.style.removeProperty('filter')
      img.removeAttribute('srcset')
      img.closest('picture')?.querySelectorAll('source[srcset]').forEach(el => el.removeAttribute('srcset'))
      if (src !== change.url) img.src = change.url
    }
    img.alt = change.alt
    if (change.alt) img.removeAttribute('aria-hidden')
    const tile = img.closest('[data-photo],[data-lightbox-src]')
    if (tile) {
      tile.setAttribute('aria-label', (en ? 'Enlarge photo' : 'Xem ảnh lớn') + (change.alt ? ' · ' + change.alt : ''))
      if (tile.hasAttribute('data-lightbox-src')) {
        tile.dataset.lightboxSrc = img.src
        tile.dataset.lightboxAlt = change.alt
        tile.dataset.lightboxCaption = change.alt
      }
    }
    const caption = img.closest('figure,.photo-captioned')?.querySelector('figcaption,.credit span')
    if (caption && !caption.querySelector('a,button')) {
      if (caption.textContent !== change.alt) caption.textContent = change.alt
      const info = caption.parentElement.querySelector('.photo-info')
      if (info) info.hidden = !change.alt
    }
  }
}

function start() {
  project()
  new MutationObserver(records => {
    if (records.some(record => record.type === 'attributes' ||
      [...record.addedNodes].some(el => el.nodeType === 1 &&
        (el.matches('img,figcaption') || el.querySelector('img,figcaption'))))) project()
  }).observe(document.body, {childList:true, subtree:true, attributes:true, attributeFilter:['src']})
  if (owner) import('./photo-editor.js' + revision)
    .then(({ mount }) => mount(entries, photos, en))
}

if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start, {once:true})
else start()
