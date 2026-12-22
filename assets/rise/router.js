// Each navigation reloads the canonical Pages URL. A view identifies a sub-screen only.
(async function startRise() {
  const { modes, routes, images, version } = window.rise
  const body = document.body, main = document.querySelector('main')
  const en = document.documentElement.lang === 'en'
  const query = new URLSearchParams(location.search)
  const base = key => key.replace(/^en-/, '')
  window.hasPage = key => Object.hasOwn(modes, key)
  const requested = query.get('view')
  // Existing invitations, bookmarks and album links belong to the full editors.
  if (!requested && body.dataset.id==='staff' && ['invite','tab','auth_error'].some(k=>query.has(k))) {
    location.replace('/admin/manage/'+location.search)
    return
  }
  if (!requested && body.dataset.id==='media' && query.has('album')) {
    location.replace('/media/manage/'+location.search)
    return
  }
  let key = body.dataset.id
  if (hasPage(requested) && base(requested)!=='article' && requested.startsWith('en-') === en) key = requested
  else if (query.get('tab') === 'member') key = en ? 'en-join' : 'login'
  else if (['#holaconnect','#holaheart','#holagreen'].includes(location.hash)) key = (en?'en-':'') + location.hash.slice(5)
  const section = base(key)
  if (key!==body.dataset.id) {
    document.querySelector('meta[name=robots]')?.setAttribute('content','noindex, follow')
  }
  if(location.protocol==='https:' && 'serviceWorker' in navigator)
    navigator.serviceWorker.register('/sw.js').catch(()=>{})
  const eventPath = location.pathname.match(/^\/(?:su-kien|en\/events)\/([^/]+)/)
  window.eventId = eventPath ? decodeURIComponent(eventPath[1]) : query.get('eventId') || ''
  window.filterKey = ['connect','heart','green'].includes(query.get('filter')) ? query.get('filter') : 'all'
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
      : 'partner'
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
    // Distinguish the Rise album chooser from older direct workspace links.
    if (page==='media' && window.context) params.set('view','media')
    if (['schedule','upcoming'].includes(page) && window.filterKey!=='all') params.set('filter', window.filterKey)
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
  // Never leave the previous screen's controls active while resolving an event.
  const loading = key!==body.dataset.id || !main.childElementCount || section==='schedule'
  let loadingTimer
  if (loading) {
    main.className='inner'
    main.replaceChildren()
    loadingTimer=setTimeout(()=>{
      const status=document.createElement('p')
      status.setAttribute('role','status')
      status.textContent=section==='reserve' ? (en?'Checking availability…':'Đang kiểm tra chỗ trống…')
        : (en?'Loading…':'Đang tải…')
      main.replaceChildren(status)
    },150)
  }
  try {
    const setupPage=window.setupRiseNavigation(key)
    const calendar=window.programme.load()
    const fragments = ['home','about','article','journey','partner','bio','policy','privacy','offline','not-found','staff','media'].includes(section) && key===body.dataset.id
      ? {} : await fetch('/assets/rise/'+(en?'en':'vi')+'.json?v='+version).then(r=>r.json())
    window.album4 = k => fragments[k]?.[1]?.replace(/\/assets\/rise\/img\/(\w+)\.\w+/g,'@$1@') || ''
    await calendar
    state.booked=!!(window.eventId && read('booking.'+window.eventId))
    const selected=window.programme.resolve(key)
    const mode=modes[selected]
    clearTimeout(loadingTimer)
    if (loading || selected!==body.dataset.id) {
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
    main.style.visibility=''
    setupPage(selected)
    await window.live.mount(window)
    for(const link of document.querySelectorAll('a[data-go]')){
      if(hasPage(link.dataset.go) && !link.dataset.programme && link.getAttribute('href')!=='#cancel')
        link.href=riseLink(link.dataset.go)
    }
    const pair={login:'join',join:'login',policy:'privacy',privacy:'policy'}
    const target=(en?'':'en-')+(pair[base(selected)]||base(selected))
    if (hasPage(target) && base(selected)!=='article') {
      for (const link of document.querySelectorAll('.lang-switch,.drawer-en')){
        link.href=riseLink(target)
        link.lang=en?'vi':'en'
        link.dataset.locale=target
      }
    }
    if (selected==='article'||selected==='en-article') {
      const lang=document.querySelector('#cms-source').content.querySelector('.lang-switch')
      if (lang) document.querySelectorAll('.lang-switch,.drawer-en').forEach(a=>a.href=lang.href)
    }
    const page=base(selected)
    const diary=['after','article','music','mother'].includes(page)&&!main.querySelector('.jr-reader[data-story-kind=community]')
      ? await import('/assets/rise/event-diary.js?v='+version).catch(()=>null) : null
    if(main.querySelector('[data-yt-facade]'))import('/assets/js/story-card.js?v='+version).catch(()=>{})
    restorePublicSections(page, main, en, diary)
    applyPhotoSettings(main, en)
    body.dataset.ready='true'
  } catch(error) {
    clearTimeout(loadingTimer)
    console.error(error)
    main.style.visibility=''
    const retry=document.createElement('button')
    retry.className='go'
    retry.textContent=en?'Unable to load. Retry':'Chưa tải được trang. Thử lại'
    retry.onclick=()=>location.reload()
    main.replaceChildren(retry)
  }
})()

// Only project public content already rendered by the CMS. Never publish journal entries.
function restorePublicSections(page,main,en,diary){
 const source=document.querySelector('#cms-source').content
 const t=(vi,english)=>en?english:vi
 const add=(parent,tag,text,cls)=>{
  const node=document.createElement(tag)
  if(cls)node.className=cls
  if(text)node.textContent=text
  parent.append(node)
  return node
 }
 const section=title=>{
  const block=add(main,'section','','public-copy')
  add(block,'h2',title)
  return block
 }
 if(page==='about'){
  const mvRows=source.querySelectorAll('.about-mv-item')
  if(mvRows.length){
   const sec=add(main,'section','','about-ed about-mv-sec')
   const head=add(sec,'div','','about-ed-head')
   add(head,'small',t('Định hướng','Direction'))
   add(head,'h2',t('Sứ mệnh và tầm nhìn','Mission and vision'))
   const grid=add(sec,'div','','about-mv-grid')
   for(const row of mvRows){
    const item=add(grid,'article','','about-mv-card')
    const heading=row.querySelector('h3')
    if(heading)add(item,'h3',heading.textContent)
    const p=row.querySelector('p')
    if(p)add(item,'p',p.textContent)
   }
  }
  const valRows=source.querySelectorAll('.editorial-strip-item')
  if(valRows.length){
   const sec=add(main,'section','','about-ed about-values-sec')
   const lead=add(sec,'div','','about-values-lead')
   add(lead,'small',t('Cách chúng mình đồng hành','How we show up'))
   add(lead,'h2',t('Hệ giá trị','Our values'))
   add(lead,'p',t('Bốn điều được giữ xuyên suốt từ buổi gặp đầu tiên đến mọi hoạt động hôm nay.','Four habits we keep from the very first gathering to every event today.'))
   const photo=add(lead,'figure','','about-values-photo')
   const img=add(photo,'img')
   img.src=window.asset('m3')||'/assets/rise/img/m3.webp'
   img.alt=t('Những khoảnh khắc lắng nghe tại HolaRise','Moments of listening at HolaRise')
   img.loading='lazy'
   const list=add(sec,'div','','about-values-list')
   for(const row of valRows){
    const item=add(list,'article','','about-value-row')
    const label=row.querySelector('.value-num')
    if(label)add(item,'span',label.textContent,'about-value-num')
    const body=add(item,'div','','about-value-body')
    const heading=row.querySelector('h3')
    if(heading)add(body,'h3',heading.textContent)
    const p=row.querySelector('p')
    if(p)add(body,'p',p.textContent)
   }
  }
  const prinRows=source.querySelectorAll('.editorial-index-row')
  if(prinRows.length){
   const sec=add(main,'section','','about-ed about-principles-sec')
   const head=add(sec,'div','','about-principles-head')
   add(head,'small',t('Minh bạch và an toàn','Transparency and care'))
   add(head,'h2',t('Nguyên tắc hoạt động','Our principles'))
   const link=add(head,'a',t('Đọc đầy đủ quy tắc','Read full principles'),'textlink')
   link.href=en?'/en/privacy/':'/chinh-sach/'
   link.dataset.go=en?'en-privacy':'policy'
   const list=add(sec,'div','','about-principles-list')
   Array.from(prinRows).forEach((row,idx)=>{
    const det=add(list,'details','','about-principle-item')
    if(idx<2)det.open=true
    const sum=add(det,'summary')
    const label=row.querySelector('.editorial-index-tag')
    const heading=row.querySelector('h3')
    if(label)add(sum,'small',label.textContent)
    add(sum,'strong',(heading||label)?.textContent)
    const p=row.querySelector('p')
    if(p)add(det,'p',p.textContent)
   })
  }
  const sdgRows=source.querySelectorAll('.sdg-editorial-item')
  if(sdgRows.length){
   const sec=add(main,'section','','about-ed about-sdg-sec')
   const head=add(sec,'div','','about-ed-head')
   add(head,'small',t('Liên kết quốc tế','Global alignment'))
   add(head,'h2',t('Định hướng phát triển bền vững','Sustainable Development Goals'))
   const grid=add(sec,'div','','about-sdg-grid')
   for(const row of sdgRows){
    const item=add(grid,'article','','about-sdg-card')
    const label=row.querySelector('.sdg-code')
    const heading=row.querySelector('h3')
    if(label)add(item,'span',label.textContent,'about-sdg-badge')
    if(heading)add(item,'h3',heading.textContent)
    const p=row.querySelector('p')
    if(p)add(item,'p',p.textContent)
   }
  }
  const closing=add(main,'section','','about-closing')
  const closingCopy=add(closing,'div','','about-closing-copy')
  add(closingCopy,'small',t('Cùng bắt đầu','Join the next circle'))
  add(closingCopy,'h2',t('Hẹn gặp bạn ở buổi gần nhất tại Hòa Lạc.','See you at our next gathering in Hòa Lạc.'))
  add(closingCopy,'p',t('Đi một mình luôn có người đón. Hoặc nếu bạn đại diện câu lạc bộ, nhà trường muốn đồng tổ chức, hãy nhắn cho chúng tôi.','Coming alone is always welcome. Or if your club or school would like to co-host, send us a note.'))
  const closingActs=add(closing,'div','','about-closing-actions')
  const a1=add(closingActs,'a',t('Xem lịch hoạt động','Browse events'),'go')
  a1.href=en?'/en/schedule/':'/lich-hoat-dong/'
  a1.dataset.go=en?'en-schedule':'schedule'
  const a2=add(closingActs,'a',t('Đề xuất hợp tác','Partner with us'),'textlink')
  a2.href=en?'/en/join/':'/tham-gia/'
  a2.dataset.go=en?'en-partner':'partner'
 }
 const lead=main.querySelector('.jr-lead')
 if(lead&&lead.textContent.trim()===lead.nextElementSibling?.textContent.trim())lead.remove()
 if(diary||['home','after'].includes(page)){
  window.mountEventVoices({page,main,source,en,t,add,diary})
 }
 if(page==='journey'){
  const find=window.mountEventVoices({page,main,source,en,t,add})
  mountJourney(main,source,en,add,t,find)
 }
 if(page==='article'&&main.querySelector('.jr-reader')){
  const share=main.querySelector('[data-share-story]')
  const url=location.origin+location.pathname
  share.hidden=false
  share.onclick=async()=>{
   const status=share.nextElementSibling
   try{
    if(navigator.share)await navigator.share({title:main.querySelector('h1').textContent,url})
    else{
     await navigator.clipboard.writeText(url)
     status.textContent=t('Đã sao chép liên kết','Link copied')
    }
   }catch(error){
    if(error.name!=='AbortError')status.textContent=url
   }
  }
 }
 if(page==='invite'&&window.eventData&&!session9.draft){
  const ev=window.eventData, letter=main.querySelector('.inv'), body=letter.querySelector('.invitebody')
  letter.classList.add('paper')
  const intro=letter.querySelector('.intro')
  intro.querySelector('small').textContent=t('Thư mời','An invitation')+'  ·  '+ev.pillar
  const title=intro.querySelector('h1')
  const [headline,...subtitle]=ev.title.split(' – ')
  if(subtitle.length){
   title.textContent=headline
   add(title,'span',subtitle.join(' – '),'letter-subtitle')
  }
  const copy=body.firstElementChild
  copy.prepend(add(copy,'strong',t('Gửi bạn,','Dear friend,'),'salute'))
  copy.querySelector('.act').before(add(copy,'i',t('Hẹn gặp bạn,','See you soon,')+' '+ev.pillar,'signed'))
  const photo=body.querySelector('figure')
  const first=letter.querySelector('.facts b')
  if(first)first.textContent=first.textContent.replace(ev.time,ev.time.replaceAll(' ','\u00a0'))
  if(!en&&ev.host==='Ban điều phối HolaRise')copy.querySelector('p+p').textContent='Nếu bạn đến một mình, sẽ có người ra đón. Bạn không cần giới thiệu trước cả nhóm.'

  if(ev.image&&ev.image!=='/assets/images/activity-workshop.jpg'){
   const img=add(photo,'img')
   img.alt=ev.title
   img.onerror=()=>{photo.hidden=true;body.classList.add('unillustrated')}
   img.src=ev.image
   photo.hidden=false
  }else body.classList.add('unillustrated')
  const place=letter.querySelector('.facts')?.children[1]
  if(place&&ev.location){
   const map=add(place,'a',ev.location)
   map.href='https://www.google.com/maps/search/?api=1&query='+encodeURIComponent(ev.location)
   map.target='_blank';map.rel='noopener noreferrer'
   place.replaceChildren(map)
  }
  const times=ev.time.match(/\d{1,2}[:h]\d{2}/g)||[]
  const line=add(letter,'ol','','visit-line')
  const step=(time,label)=>{
   const li=add(line,'li')
   add(li,'strong',time)
   add(li,'span',label)
  }
  step(t('Sau khi giữ chỗ','Once reserved'),ev.zaloGroupUrl?t('Lưu lịch và vào nhóm Zalo để hỏi đường hoặc ghép xe.','Save the date and join the Zalo group for directions or a shared ride.'):t('Lưu lịch. Nếu cần chỉ đường, hãy nhắn người đón.','Save the date. Message your host for directions.'))
  if(times[0])step(times[0],t('Bắt đầu buổi gặp','Gathering starts'))
  if(times[1])step(times[1],t('Kết thúc','Gathering ends'))
 }
 if(page==='reflection'){
  const form=main.querySelector('form'),choice=form.querySelectorAll('select')[1],submit=form.querySelector('button.go')
  if(!window.live.member){
   choice.closest('label').hidden=true
   choice.selectedIndex=1
   main.querySelector('.intro p').textContent=t('Lời nhắn sẽ được gửi ẩn danh cho ban tổ chức. Đừng ghi thông tin nhận dạng nếu bạn muốn giữ kín danh tính.','Your note will be sent anonymously to the organisers. Leave out identifying details to protect your privacy.')
   const login=add(main.querySelector('.intro'),'a',t('Đăng nhập để lưu nhật ký riêng','Sign in to keep a private journal'),'textlink')
   login.href=window.riseLink(en?'en-join':'login')
  }
  const update=()=>submit.textContent=submit.dataset.label=choice.selectedIndex?t('Gửi ẩn danh','Send anonymously'):t('Lưu vào nhật ký','Save to journal')
  choice.addEventListener('change',update)
  update()
 }
 if(main.classList.contains('ops'))return
 if('IntersectionObserver' in window && Element.prototype.animate)restorePageMotion(main,en)
 window.mountHolaHub({add,t,en})
}

// The calendar owns the list. Curated albums and published reports enrich a
// gathering, but neither is a prerequisite for appearing here.
function mountJourney(main,source,en,add,t,find){
 const archive=main.querySelector('.jr-events .archive')
 const feed=main.querySelector('.jr-feed')
 if(!feed||!archive)return
 const reports=new Set()
 for(const link of feed.querySelectorAll('[data-diary-link]')){
  reports.add(link.pathname)
  link.remove()
 }
 const rows=new Map(Array.from(archive.querySelectorAll('details.moment[data-event]'),row=>[row.dataset.event,row]))
 const albums=new Map((window.live.session?.albums||[]).map(a=>[a.id,a]))
 const covers=new Map(Array.from(source.querySelectorAll('[data-album-id]'),el=>[el.dataset.albumId,el.querySelector('.archive-thumb img')]))
 const entries=[], linked=new Set(), dates=new Map()
 const byKey=new Map()
 for(const album of Object.values(window.rise.archives)){
  byKey.set(album.key,album)
  const day=album.date?.match(/(\d{2})\/(\d{2})\/(\d{4})$/)
  if(day)dates.set(album.key,[day[3],day[2],day[1]].join('-'))
 }
 // Adjacent controls, never a button inside a link. Keep the original event target.
 function withFinder(row,event,curated,path){
  if(!row.querySelector('.stack img'))return row
  const label=row.querySelector('.moment-copy')
  const wrap=document.createElement('div')
  wrap.className='moment jr-print'
  wrap.dataset.event=row.dataset.event
  if(row.matches('a'))row.classList.remove('moment')
  wrap.append(row)
  const title=label.querySelector('strong').textContent
  const button=add(wrap,'button',t('Tìm ảnh của bạn','Find your photo'),'jr-find')
  button.type='button'
  button.setAttribute('aria-label',button.textContent+' · '+title)
  button.setAttribute('aria-haspopup','dialog')
  button.onclick=()=>find(curated,event?.albumId,{
   path,title,slug:path.split('/').filter(Boolean).pop(),
   pillar:event?.pillar||curated?.pillar,
   date:label.querySelector('time')?.textContent||curated?.[en?'dateEn':'date']||'',
   location:event?.location||curated?.[en?'locationEn':'location']||''
  })
  return wrap
 }
 function appendEvent(id,event,curated){
  const article=curated?.[en?'hrefEn':'href']
  const href=reports.has(article)?article:event?.href
  if(!href||!/^\/(su-kien|en\/events|hanh-trinh|en\/journey)\/[a-z0-9-]+\/$/.test(href))return
  if(en!==href.startsWith('/en/')||linked.has(href))return
  const album=albums.get(event?.albumId)
  const key=curated?.key||(album?.visibility==='public'&&album.event_id===id?album.id:null)
  const row=rows.get(key)
  const entry=document.createElement('a')
  entry.className='moment ev-entry'
  entry.href=href
  entry.dataset.event=key||id
  const stack=row?.querySelector('.stack')
  if(/^\d{4}-\d{2}-\d{2}$/.test(event?.dateIso))dates.set(entry.dataset.event,event.dateIso)
  const iso=dates.get(entry.dataset.event)
  function setMeta(meta,when,pillar){
   meta.replaceChildren()
   if(iso){
    const stamp=add(meta,'time',en?when:iso.split('-').reverse().join('.'))
    stamp.dateTime=iso
   }else if(when)meta.append(when)
   if(pillar){
    if(meta.textContent)add(meta,'b','·','jr-separator').setAttribute('aria-hidden','true')
    meta.append(pillar)
   }
  }
  if(curated&&stack?.querySelector('img')){
   const label=row.querySelector('.moment-copy')
   const date=label.querySelector('small'),place=label.querySelector('span')
   const [when,where]=date.textContent.split(/\s+·\s+/)
   const pillar=place.textContent.split(/\s+·\s+/)[0]
   setMeta(date,when,pillar)
   place.textContent=where||''
   const cover=Array.from(stack.querySelectorAll('img')).find(img=>img.getAttribute('src')===curated.photos[0])
   stack.replaceChildren(cover||stack.querySelector('img'))
   entry.append(stack,label)
  }else if(event){
   // Only use an approved photo from this event's public album. The poster
   // may be an illustration or a photograph from an unrelated gathering.
   const photo=key&&album?.visibility==='public'&&album.event_id===id&&covers.get(album.id)
   if(photo){
    const image=photo.cloneNode()
    image.alt=''
    image.sizes='(min-width: 851px) 50vw, 90vw'
    add(entry,'span','','stack').append(image)
   }
   const label=add(entry,'span','','moment-copy')
   setMeta(add(label,'small'),event.date,event.pillar)
   add(label,'strong',event.title)
   add(label,'span',event.location)
  }else return
  linked.add(href)
  rows.delete(key)
  const label=entry.querySelector('.moment-copy')
  add(label,'span',t('Xem lại buổi gặp','View event'),'jr-open')
  entries.push(withFinder(entry,event,curated,href))
 }
 const past=new Map(window.programme.past.map(ev=>[ev.id,ev]))
 for(const [id,event] of past)appendEvent(id,event,window.rise.archives[id])
 // Historic series may only exist as a published diary. Never resurrect a draft.
 for(const [id,curated] of Object.entries(window.rise.archives)){
  if(!past.has(id))appendEvent(id,null,curated)
 }
 // Keep past series with their original inline viewer. Accessible albums
 // without a public event are photos, not evidence of a past gathering.
 const albumsOnly=[]
 for(const [key,row] of rows){
  if(!byKey.has(key)){albumsOnly.push(row);continue}
  // An older series can have approved photos but no published article.
  entries.push(withFinder(row,null,byKey.get(key),en?'/en/journey/':'/hanh-trinh/'))
 }
 // Undated series follow the dated events. Promote the first cover's loading priority only.
 entries.sort((a,b)=>(dates.get(b.dataset.event)||'').localeCompare(dates.get(a.dataset.event)||''))
 const lead=entries.find(entry=>entry.querySelector('.stack img'))
 if(lead){
  lead.classList.add('jr-feature')
  lead.querySelector('.stack img').loading='eager'
 }
 archive.replaceChildren(...entries)
 archive.classList.add('journey-track')
 if(entries.length)import('/assets/js/journey-timeline.js?v='+window.rise.version)
  .then(({mount})=>mount(archive))
  .catch(()=>{}) // Navigation and the complete archive work without motion.
 if(albumsOnly.length){
  const gallery=add(main.querySelector('.jr-meetings'),'div','','jr-column')
  add(gallery,'h2',t('Ảnh cộng đồng','Community photos'))
  add(gallery,'div','','archive jr-more').append(...albumsOnly)
 }

 const stories=main.querySelector('.jr-stories')
 const tabs=main.querySelectorAll('.jr-links a')
 const hasStories=!!feed.querySelector('[data-news-card]')
 if(hasStories){
  const jump=()=>{
   const second=stories.getBoundingClientRect().top<window.innerHeight*.38
   tabs.forEach((tab,i)=>{
    if(i===Number(second))tab.setAttribute('aria-current','location')
    else tab.removeAttribute('aria-current')
   })
  }
  jump()
  window.addEventListener('scroll',jump,{passive:true})
 }
 const target=Array.from(tabs).find(tab=>tab.hash===location.hash)
 if(target)(hasStories?document.getElementById(target.hash.slice(1)):main.querySelector('.jr-meetings'))?.scrollIntoView()
}

function restorePageMotion(main,en){
 const reduced=matchMedia('(prefers-reduced-motion:reduce)')
 const lite=document.documentElement.dataset.motion==='lite'
 const hero=main.querySelector('.hero'),word=hero?.querySelector('.slogan span')
 if(word){
  const phrases=en?['connect.','listen.','give back.']:['kết nối.','đối thoại.','góp sức.']
  const loadFriends=()=>{
   if(reduced.matches)return
   reduced.removeEventListener('change',loadFriends)
   import('/assets/js/hero-friends.js?v='+window.rise.version)
    .then(({mount})=>mount(hero))
    .catch(()=>{}) // Optional artwork must never interrupt the main navigation.
  }
  if(reduced.matches)reduced.addEventListener('change',loadFriends)
  else loadFriends()
  let i=0,timer,visible=true,transition
  function cycle(){
   clearInterval(timer)
   transition?.cancel()
   const paused=reduced.matches||document.hidden||!visible
   hero.classList.toggle('offscreen',paused)
   if(paused)return
   timer=setInterval(()=>{
    word.textContent=phrases[++i%phrases.length]
    transition=word.animate([{transform:'translate3d(0,.45em,0)',opacity:0},
     {transform:'translate3d(0,0,0)',opacity:1}],{duration:lite?240:420,easing:'cubic-bezier(.2,.8,.2,1)'})
   },2800)
  }
  new IntersectionObserver(([entry])=>{visible=entry.isIntersecting;cycle()}).observe(hero)
  document.addEventListener('visibilitychange',cycle)
  reduced.addEventListener('change',cycle)
 }
 const all=(selector,root=main)=>Array.from(root.querySelectorAll(selector))
 const live=new Set(),effects=new Map()
 const out='cubic-bezier(.19,1,.25,1)',smooth='cubic-bezier(.65,0,.22,1)'
 function run(el,frames,ms,delay=0,curve=out){
  if(!el||reduced.matches||document.hidden||!el.animate)return
  const a=el.animate(frames,{duration:ms,easing:curve,delay,fill:'backwards'})
  live.add(a)
  a.onfinish=a.oncancel=()=>live.delete(a)
  return a
 }
 const stagger=(i,n=4)=>Math.min(n,i)*65
 function rise(el,delay=0,y=22,duration=580){
  run(el,[{opacity:0,translate:'0 '+y+'px'},{opacity:1,translate:'0 0'}],duration,delay)
 }
 function draw(path,ms=800,delay=0){
  if(!path||reduced.matches)return
  const l=path.getAttribute('pathLength')||Math.ceil(path.getTotalLength())+2
  run(path,[{strokeDasharray:l+' '+l,strokeDashoffset:l},{strokeDasharray:l+' '+l,strokeDashoffset:0}],ms,delay,'cubic-bezier(.38,0,.2,1)')
 }
 function words(el){
  if(el.querySelector('a,button,input,select,textarea'))return rise(el,0,9,270)
  if(!el.querySelector('.word8')){
   const walk=document.createTreeWalker(el,NodeFilter.SHOW_TEXT)
   const nodes=[];while(walk.nextNode())nodes.push(walk.currentNode)
   for(const text of nodes){
    if(!text.textContent.trim()||text.parentElement.closest('svg'))continue
    const frag=document.createDocumentFragment()
    for(const part of text.textContent.split(/(\s+)/)){
     if(!part.trim())frag.append(part)
     else {const span=document.createElement('span');span.className='word8';span.textContent=part;frag.append(span)}
    }
    text.replaceWith(frag)
   }
  }
  const parts=all('.word8',el)
  parts.forEach((w,i)=>run(w,[{opacity:0,transform:'perspective(460px) translateY(.74em) rotateX(-54deg)',clipPath:'inset(-40% -20% 110%)'},
   {opacity:1,offset:.68,clipPath:'inset(-40% -20% -40%)'},
   {opacity:1,transform:'perspective(460px) translateY(0) rotateX(0)',clipPath:'inset(-40% -20% -40%)'}],740,i*Math.min(72,335/parts.length)))
 }
 function develop(el,i=0){
  const lag=stagger(i%3)
  if(lite){
   run(el,[{opacity:0},{opacity:1}],260,lag,'ease-out')
   return
  }
  run(el,[{opacity:0,transform:'translate3d(0,16px,0)'},{opacity:1,transform:'translate3d(0,0,0)'}],560,lag,'cubic-bezier(.2,.8,.2,1)')
  const img=el.matches('img')?el:el.querySelector('img')
  run(img,[{transform:'scale(1.045)'},{transform:'scale(1)'}],680,lag,'cubic-bezier(.2,.8,.2,1)')
 }
 function sketch(svg,delay=0){
  if(!svg||reduced.matches||svg.getAnimations({subtree:true}).some(a=>live.has(a)))return
  const paths=all('path',svg)
  const kind=svg.closest('article')?.id || (svg.closest('.feature7') && document.body.dataset.page)
  function pop(node,wait,origin='50% 80%',tilt=0){
   if(!node)return
   node.style.transformOrigin=origin
   run(node,[{transform:'scale(.08) rotate('+tilt+'deg)',opacity:0},{transform:'scale(1.09) rotate(-3deg)',opacity:1,offset:.65},{transform:'none',opacity:1}],650,delay+wait,'cubic-bezier(.24,.78,.28,1)')
  }
  if(kind==='connect'){
   draw(paths[0],730,delay)
   for(const p of paths.slice(1,4)){
    p.style.transformOrigin='55% 65%'
    run(p,[{transform:'translate(-38px,31px) rotate(-62deg) scale(.45)',opacity:0},{transform:'translate(4px,-7px) rotate(14deg)',opacity:1,offset:.65},{transform:'none',opacity:1}],780,delay+65,'cubic-bezier(.3,.82,.24,1)')
   }
   pop(paths[4],480,'50% 45%')
  }else if(kind==='heart'){
   pop(paths[0],0,'30% 80%',-18);draw(paths[1],840,delay+185);pop(paths[2],540)
  }else{
   pop(paths[1],130,'48% 72%',22);pop(paths[0],270,'50% 58%',-20)
   draw(paths[2],670,delay+85);draw(paths[3],650,delay+165);pop(paths[4],320)
   paths.slice(5).forEach(p=>draw(p,720,delay))
  }
 }
 const onView=(selector,fn)=>all(selector).forEach((e,i)=>effects.set(e,()=>fn(e,i)))
 onView('#arrival .copy h2,#programs h2,#gallery h2,.duet :is(h1,h2),.inner h1,.inner .band h2,.inner .hello h2,.inner .empty h2,.inner .subhead,.about-story-copy h2,.about-pillars-head h2,.about-ed-head h2,.about-values-lead h2,.about-principles-head h2,.about-closing h2',words)
 onView('.spread4 .copy p,.duet-copy p,.inner .intro>p,.inner .intro>small,.inner .facts,.inner .stamp,.inner .meeting,.inner .act,.inner .after4 .copy p,.inner .filters,.inner .cal .empty,.inner .tools,.inner .feedbackState,.inner .legal,.inner .opslink,.inner .worklist>div,.inner .rows>a,.inner .next-event,.inner .personal aside,.inner .split dl,.inner .tabs,.inner .pill,.inner .ticket,.inner .flag,.about-hero-actions,.about-story-copy p,.about-story-links,.about-pillar-row,.about-mv-card,.about-value-row,.about-principle-item,.about-sdg-card,.about-closing-copy p,.about-closing-actions',(e,i)=>rise(e,stagger(i%4),lite?10:20,lite?280:560))
 onView('.about-story-media,.about-values-photo',(e,i)=>develop(e,i))

 onView('.inner .feedbackState.success svg path,.inner .flag svg path',p=>draw(p,450,80))
 onView('.today',e=>{rise(e);run(e,[{clipPath:'inset(0 80% 0 0)'},{clipPath:'inset(0)'}],620)})
 onView('.photos4',el=>{
  all('.shot4',el).forEach((a,i)=>{
   const x=[5,-49,54][i%3],y=[14,-27,-44][i%3],angle=[8,-19,19][i%3]
   run(a,[{translate:x+'% '+y+'%',rotate:angle+'deg',scale:'.76',opacity:0},{opacity:1,offset:.38},{translate:'0 0',rotate:'0deg',scale:'1',opacity:1}],1010,i*142,'cubic-bezier(.2,.86,.22,1)')
   run(a.querySelector('img'),[{scale:'1.16'},{scale:'1'}],1350,i*128)
  })
  draw(el.querySelector('path'),750,415)
 })

 // Reuse the same strokes on mobile, but scrub their paused timelines by
 // distance. Each icon has its own interval, independent of scroll speed.
 const phone=matchMedia('(max-width:760px)')
 const programs=main.querySelector('#programs .list')
 const rows=all('#programs .list article')
 if(programs && rows.length){
  let frame,tracks=[],near=false
  function paint(){
   frame=0
   if(!tracks.length)return
   const h=innerHeight
   const positions=tracks.map(({svg})=>{
    const box=svg.getBoundingClientRect()
    return box.top+box.height/2
   })
   // Start when the icon is visible. Keep each stroke within one row.
   const span=Math.min(160,h*.22,...rows.map(row=>row.offsetHeight))
   tracks.forEach(({animations,end},i)=>{
    const progress=Math.min(1,Math.max(0,(h-36-positions[i])/span))
    for(const a of animations)a.currentTime=progress*end
   })
  }
  function schedule(){
   if(near && tracks.length && !frame)frame=requestAnimationFrame(paint)
  }
  function sync(){
   for(const {animations} of tracks)for(const a of animations)a.cancel()
   tracks=[]
   if(lite || !phone.matches || reduced.matches || document.hidden)return
   for(const row of rows){
    const svg=row.querySelector('svg.art')
    if(!svg)continue
    sketch(svg)
    const animations=svg.getAnimations({subtree:true}).filter(a=>live.has(a))
    for(const a of animations){
     live.delete(a)
     a.pause()
     a.effect.updateTiming({fill:'both'})
    }
    const end=Math.max(0,...animations.map(a=>a.effect.getComputedTiming().endTime))
    tracks.push({svg,animations,end})
   }
   paint()
  }
  new IntersectionObserver(([entry])=>{
   near=entry.isIntersecting
   if(near)schedule()
  },{rootMargin:'200px'}).observe(programs)
  if('ResizeObserver' in window)new ResizeObserver(schedule).observe(main)
  window.addEventListener('scroll',schedule,{passive:true})
  window.addEventListener('resize',schedule)
  phone.addEventListener('change',sync)
  reduced.addEventListener('change',sync)
  document.addEventListener('visibilitychange',sync)
  sync()
 }
 onView('#programs .list article',(el,i)=>{
  if(phone.matches)return
  const t=i*155
  run(el.querySelector('.rule'),[{scale:'0 1'},{scale:'1 1'}],720,t)
  rise(el.querySelector('h3'),t+80)
  rise(el.querySelector('p'),t+155,16)
  sketch(el.querySelector('svg'),t+45)
 })
 onView('main .mark .art,main .formgrid>.art,main .formgrid>div>.art',(el,i)=>sketch(el,i*65+125))
 onView('.wall button,.duet figure,.inner .spread figure:not(.cluster),.inner .cluster img,.inner .portrait,.inner .cover figure,.inner .rail img,.inner .cal figure,.inner .asidephoto,.inner .panorama>img,.inner .after4>figure,.inner .recovery7 figure,.inner .strip7 img,.inner .split>div>img,.inner .split>figure',develop)
 onView('main .poster,.inner .post4',e=>run(e,[{opacity:0,transform:'perspective(950px) rotateY(-24deg) rotateZ(-5deg) translateY(55px) scale(.86)'},{opacity:1,transform:'none'}],820))
 onView('main .thread path,main .shuttle path[stroke-dasharray]',p=>draw(p,940,170))
 onView('main .moment', (el,i)=>{
  if(el.closest('.journey-track'))return
  // Keep the summary target stationary under a finger.
  all('.stack img',el).forEach((img,j)=>run(img,[{rotate:(j===0?13:-10)+'deg',translate:'0 12%',opacity:0},{rotate:'0deg',translate:'0 0',opacity:1}],670,stagger(i%3)+j*67))
 })
 onView('main .photos button', (el,i)=>rise(el,stagger(i%4),15,425))
 onView('.film7',el=>run(el,[{opacity:0,translate:'8% 0'},{opacity:1,translate:'0 0'}],950))

 // Hidden tabs and quiet mode should not consume the entrance animations.
 const observer=new IntersectionObserver(entries=>{
  if(document.hidden||reduced.matches)return
  for(const {target,isIntersecting} of entries){
   if(!isIntersecting)continue
   observer.unobserve(target)
   effects.get(target)?.()
   effects.delete(target)
  }
 },{rootMargin:'0px 0px -3% 0px'})
 const pending=new Map()
 function settle(){
  for(const animation of live)animation.cancel()
  for(const finish of [...pending.values()])finish()
 }
 function observe(){
  observer.disconnect()
  if(document.hidden||reduced.matches){settle();return}
  for(const el of effects.keys())observer.observe(el)
 }
 observe()
 document.addEventListener('visibilitychange',observe)
 reduced.addEventListener('change',observe)
 main.addEventListener('focusin',e=>{
  for(const animation of live){
   if(animation.effect.target.contains(e.target))animation.cancel()
  }
 })
 for(const el of all('#programs article,.feature7 .mark')){
  el.addEventListener('pointerenter',e=>{
   if(e.pointerType==='mouse' && !(phone.matches && el.closest('#programs')))sketch(el.querySelector('.art'))
  })
 }

 // Animate the measured heights. On reversal take the current rendered
 // height before cancelling, and let only the latest click settle state.
 for(const el of all('details.moment,.qa details,details.authfold')){
  const summary=el.querySelector(':scope > summary')
  if(!summary)continue
  let anim,wants
  summary.addEventListener('click',e=>{
   if(reduced.matches||e.defaultPrevented||e.target.closest('a,button,input'))return
   e.preventDefault()
   wants=anim?!wants:!el.open
   const from=el.getBoundingClientRect().height
   anim?.cancel()
   el.style.overflow='clip'
   el.open=wants
   const to=el.getBoundingClientRect().height
   el.open=true
   const a=anim=el.animate([{height:from+'px'},{height:to+'px'}],
    {duration:wants?425:275,easing:wants?out:smooth})
   const finish=()=>{
    if(anim!==a)return
    el.open=wants
    anim=null
    a.cancel()
    pending.delete(el)
    el.style.overflow=''
   }
   pending.set(el,finish)
   a.onfinish=finish
   if(wants&&!el.querySelector('.photos'))rise(summary.nextElementSibling,35,8,310)
  })
 }
 if(all('[data-filter]').length){
  window.addEventListener('click',e=>{
   if(!e.target.closest('[data-filter]'))return
   all('.next-event:not([hidden]),[data-green]:not([hidden]),[data-none]:not([hidden])').forEach((el,i)=>{
    observer.unobserve(el)
    effects.delete(el)
    for(const a of el.getAnimations())if(live.has(a))a.cancel()
    rise(el,stagger(i),10,310)
   })
  },true)
 }
}

function applyPhotoSettings(main, en) {
  const data = document.getElementById('rise-visuals')
  if (!data) return
  const photos = JSON.parse(data.textContent)
  for (const img of main.querySelectorAll('img')) {
    const src = img.getAttribute('src')
    const asset = img.dataset.originalPhoto || /^\/assets\/rise\/img\/(\w+)\.webp$/.exec(src)?.[1]
    if (!asset) continue
    const shared = photos['asset-' + asset]
    const local = photos[img.dataset.risePhoto]
    if (!shared && !local) continue
    const url = local?.url || shared?.url
    // A live cover or album record takes priority over its template placeholder.
    if (img.dataset.originalPhoto && src !== url) continue
    const field = en ? 'altEn' : 'alt'
    const alt = local?.[field] || (!local?.url && shared?.[field])
    if (url && src !== url) {
      img.removeAttribute('srcset')
      img.src = url
    }
    if (alt || url) {
      img.alt = alt || ''
      if (alt) img.removeAttribute('aria-hidden')
      const credit = img.id === 'heroimg' && main.querySelector('.credit span')
      if (credit) credit.textContent = alt || (en ? 'HolaRise archive' : 'Tư liệu HolaRise')
    }
    for (const prefix of ['', 'm']) {
      const x = prefix+'x', y = prefix+'y'
      const frame = local?.[x] != null ? local : local?.url ? null : shared
      if (frame?.[x] == null) continue
      img.setAttribute('data-'+prefix+'framed', '')
      img.style.setProperty('--'+prefix+'frame', frame[x]+'% '+frame[y]+'%')
    }
  }
}
