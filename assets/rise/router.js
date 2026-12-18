// Each navigation reloads the canonical Pages URL. A view identifies a sub-screen only.
(async function startRise() {
  const { modes, routes, images, version } = window.rise
  const body = document.body, main = document.querySelector('main')
  const en = document.documentElement.lang === 'en'
  const query = new URLSearchParams(location.search)
  const base = key => key.replace(/^en-/, '')
  window.hasPage = key => Object.hasOwn(modes, key)
  const requested = query.get('view')
  let key = body.dataset.id
  if (hasPage(requested) && base(requested)!=='article' && requested.startsWith('en-') === en) key = requested
  else if (query.get('tab') === 'member') key = en ? 'en-join' : 'login'
  else if (['#holaconnect','#holaheart','#holagreen'].includes(location.hash)) key = (en?'en-':'') + location.hash.slice(5)
  const section = base(key)
  if (key!==body.dataset.id) {
    main.style.visibility='hidden'
    document.querySelector('meta[name=robots]')?.setAttribute('content','noindex, follow')
  }
  if(location.protocol==='https:' && 'serviceWorker' in navigator)
    navigator.serviceWorker.register('/sw.js').catch(()=>{})
  const eventPath = location.pathname.match(/^\/(?:su-kien|en\/events)\/([^/]+)/)
  window.eventId = eventPath ? decodeURIComponent(eventPath[1]) : query.get('eventId') || ''
  window.filterKey = query.get('filter') || 'all'
  window.context = query.get('album') || ''
  window.asset = k => Object.hasOwn(images,k) ? images[k] : ''
  const read = k => { try { return JSON.parse(sessionStorage.getItem('rise.'+k)) } catch { return null } }
  const save = (k,v) => { try { sessionStorage.setItem('rise.'+k,JSON.stringify(v)) } catch {} }
  const state = window.session9 = { work:{}, ...read('return') }
  if (section==='editor' || (section==='invite' && query.has('draft'))) Object.assign(state,read('preview'))
  window.messageTeam = state.from === 'shift'
  if (section==='keepsake') {
    const photo = read('photo')
    if (photo?.src && new URL(photo.src,location.origin).origin===location.origin) {
      window.photo4=photo.src
      window.event4=photo.album
    }
  }
  const eventViews=['invite','reserve','confirmed','ticket','calendar','zalo','after','sold','postponed','cancelled']
  window.riseLink = target => {
    if (!hasPage(target)) return en?'/en/':'/'
    const page = base(target), english=target.startsWith('en-')
    const local = name => (english ? 'en-' : '') + name
    const group = modes[target]==='ops' ? (['moderate','vault','edit'].includes(page)?'media':'staff')
      : eventViews.includes(page)||page==='upcoming'?'schedule'
      : ['connect','heart','green','faq'].includes(page)?'about'
      : ['father','hill','mother','music','album','fatherset','hillset','concert','upload','remove','reflection','keepsake'].includes(page)?'journey'
      : english?'join':'partner'
    const url = new URL(routes[target] || routes[local(group)],location.origin)
    const params=url.searchParams
    if(!routes[target] && page!=='upcoming') params.set('view',target)
    if(page==='invite' && state.draft && state.editId) params.set('draft','1')
    else if (window.eventId && (eventViews.includes(page) || ['login','join','register','account','shift','inbox'].includes(page) || modes[target]==='ops')) {
      const ev=window.eventData
      if (ev && ev.id===window.eventId && ['invite','after','sold','postponed','cancelled'].includes(page) && ev.slug && (!english || ev.href.startsWith('/en/events/'))) {
        url.pathname=(english?'/en/events/':'/su-kien/')+encodeURIComponent(ev.slug)+'/'
        params.delete('view')
      } else params.set('eventId',window.eventId)
    }
    if (window.context && (group==='journey'||group==='media')) params.set('album', window.context)
    if (page==='schedule' && window.filterKey!=='all') params.set('filter', window.filterKey)
    return url.pathname+url.search
  }
  window.go = target => {
    if(!hasPage(target)) return
    if(state.booked && window.eventId) save('booking.'+window.eventId,true)
    save('return',{from:state.from,absent:state.absent})
    if (['editor','invite'].includes(base(target))) save('preview',state.editId ? {draft:state.draft,editId:state.editId}:null)
    if(base(target)==='keepsake') save('photo',{src:window.photo4,album:window.event4})
    location.assign(riseLink(target))
  }

  // Never submit a browser GET with form values, even while the page is starting.
  document.addEventListener('submit',e=>e.preventDefault(),true)
  window.addEventListener('pageshow',e=>{ if(e.persisted) location.reload() })
  try {
    const calendar=window.programme.load()
    const fragments = ['home','about','article','partner','bio','policy','privacy','offline','not-found','staff','media'].includes(section) && key===body.dataset.id
      ? {} : await fetch('/assets/rise/'+(en?'en':'vi')+'.json?v='+version).then(r=>r.json())
    window.album4 = k => fragments[k]?.[1]?.replace(/\/assets\/rise\/img\/(\w+)\.\w+/g,'@$1@') || ''
    await calendar
    state.booked=!!(window.eventId && read('booking.'+window.eventId))
    const selected=window.programme.resolve(key)
    const mode=modes[selected]
    if (selected!==body.dataset.id || !main.childElementCount) {
      const [title,html]=fragments[selected]
      main.innerHTML=html
      if (!eventPath) document.title=title+' · HolaRise'
    }
    if (mode==='ops') document.querySelector('#proposal')?.remove()
    main.className=mode==='home'||mode==='partner'?'':'inner '+mode
    body.className='a '+(mode==='home'?'home':mode==='partner'?'partnerview':'inside')
    window.id=body.dataset.id=selected
    body.dataset.page=base(selected)
    body.dataset.tt=mode==='home'?window.demo:'empty'
    if (base(selected)==='journey') {
      // Reuse the live CMS list for published stories beyond the four curated albums.
      const content = document.getElementById('cms-source').content
      const extra = document.createElement('div')
      extra.className='rows'
      for (const card of content.querySelectorAll('[data-news-card]')) {
        const source=card.querySelector('a.card-link')
        if (!source || source.origin!==location.origin) continue
        const link=document.createElement('a')
        link.href=source.href
        for(const [tag,text] of [['small',card.querySelector('time')?.textContent],['strong',source.textContent]]){
          const item=document.createElement(tag)
          item.textContent=text||''
          link.append(item)
        }
        extra.append(link)
      }
      if (extra.childElementCount) main.querySelector('.archive')?.append(extra)
    }
    main.style.visibility=''
    window.setupRise()
    await window.live.mount(window)
    for(const link of document.querySelectorAll('a[data-go]')){
      if(hasPage(link.dataset.go) && !link.dataset.programme && link.getAttribute('href')!=='#cancel')
        link.href=riseLink(link.dataset.go)
    }
    if (selected==='article'||selected==='en-article') {
      const lang=document.querySelector('#cms-source').content.querySelector('.lang-switch')
      if (lang) document.querySelectorAll('.lang-switch,.drawer-en').forEach(a=>a.href=lang.href)
    }
    body.dataset.ready='true'
  } catch(error) {
    console.error(error)
    main.style.visibility=''
    const retry=document.createElement('button')
    retry.className='go'
    retry.textContent=en?'Unable to load. Retry':'Chưa tải được trang. Thử lại'
    retry.onclick=()=>location.reload()
    main.replaceChildren(retry)
  }
})()
