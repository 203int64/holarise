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
    main.style.visibility=''
    window.setupRise()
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
    restorePublicSections(base(selected), main, en)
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

// Only project public content already rendered by the CMS. Never publish journal entries.
function restorePublicSections(page,main,en){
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
  for(const [selector,title] of [
   ['.about-mv-item',t('Sứ mệnh và tầm nhìn','Mission and vision')],
   ['.editorial-strip-item',t('Hệ giá trị','Our values')],
   ['.editorial-index-row',t('Nguyên tắc hoạt động','Our principles')],
   ['.sdg-editorial-item',t('Định hướng phát triển bền vững','Sustainable Development Goals')]
  ]){
   const rows=source.querySelectorAll(selector)
   if(!rows.length)continue
   const grid=add(section(title),'div','','public-grid')
   for(const row of rows){
    const item=add(grid,'article')
    const heading=row.querySelector('h3')
    const label=row.querySelector('.value-num,.sdg-code,.editorial-index-tag')
    if(heading && label)add(item,'small',label.textContent)
    add(item,'h3',(heading||label)?.textContent)
    add(item,'p',row.querySelector('p')?.textContent)
   }
  }
 }
 if(page==='home'||page==='about'){
  const quotes=new Map()
  for(const card of source.querySelectorAll('[data-voice-quote],.testimonial-card')){
   const quote=card.dataset.voiceQuote||card.querySelector('.testimonial-quote')?.textContent
   const author=card.dataset.voiceName||card.querySelector('.testimonial-author strong')?.textContent
   if(quote&&author)quotes.set(quote.replace(/[“”]/g,''),author)
  }
  if(quotes.size){
   const block=section(t('Sau buổi gặp','After the gathering'))
   const list=add(block,'div','','public-grid voices')
   for(const [quote,author] of quotes){
    const item=add(list,'blockquote')
    add(item,'p','“'+quote+'”')
    add(item,'cite',author)
   }
   const link=add(block,'a',t('Viết cảm nghĩ','Write a reflection'),'textlink')
   link.href=window.riseLink(en?'en-reflection':'reflection')
  }
 }
 if(page==='journey'){
  const archive=main.querySelector('.archive')
  const stories=document.createElement('section')
  stories.className='story-list'
  for(const card of source.querySelectorAll('[data-news-card]')){
   const original=card.querySelector('a.card-link')
   const href=original?.getAttribute('href')
   if(!href)continue
   const url=new URL(href,location.href)
   if(url.origin!==location.origin||!url.pathname.startsWith(en?'/en/journey/':'/hanh-trinh/'))continue
   const link=add(stories,'a')
   link.href=url.href
   const image=card.querySelector('img')
   if(image)link.append(image.cloneNode())
   const copy=add(link,'div')
   add(copy,'small',t('Bài viết','Story')+' · '+(card.querySelector('time')?.textContent||''))
   add(copy,'h2',original.textContent)
   add(copy,'p',card.querySelector('.card-text')?.textContent)
   add(copy,'span',t('Đọc bài viết','Read story'),'textlink')
  }
  if(stories.childElementCount)archive?.querySelector('.mast')?.after(stories)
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

function restorePageMotion(main,en){
 const reduced=matchMedia('(prefers-reduced-motion:reduce)')
 const hero=main.querySelector('.hero'),word=hero?.querySelector('.slogan span')
 if(word){
  const phrases=en?['connect.','listen.','give back.']:['kết nối.','đối thoại.','góp sức.']
  let i=0,timer,visible=true
  function cycle(){
   clearInterval(timer)
   const paused=reduced.matches||document.hidden||!visible
   hero.classList.toggle('offscreen',paused)
   if(paused)return
   timer=setInterval(()=>{
    const fade=word.animate([{opacity:1},{opacity:0,transform:'translateY(-.18em)'}],180)
    fade.onfinish=()=>{
     word.textContent=phrases[++i%phrases.length]
     if(!reduced.matches)word.animate([{opacity:0,transform:'translateY(.3em)'},{opacity:1,transform:'none'}],{duration:440,easing:'ease-out'})
    }
   },3200)
  }
  new IntersectionObserver(([entry])=>{visible=entry.isIntersecting;cycle()}).observe(hero)
  document.addEventListener('visibilitychange',cycle)
  reduced.addEventListener('change',cycle)
 }
 // Observe individual tiles so that narrow screens do not finish a whole
 // row's animation while the later items are still below the viewport.
 const active=new Set()
 function play(el,frames,ms,delay=0){
  if(!el||reduced.matches||document.hidden)return
  const effect=el.animate(frames,{duration:ms,delay,fill:'backwards',easing:'cubic-bezier(.2,.74,.24,1)'})
  active.add(effect)
  effect.onfinish=effect.oncancel=()=>active.delete(effect)
 }
 function rise(el,delay=0){
  play(el,[{opacity:0,translate:'0 26px'},{opacity:1,translate:'0 0'}],740,delay)
 }
 function draw(path,delay){
  if(!path)return
  const length=path.getTotalLength()
  play(path,[{strokeDasharray:String(length),strokeDashoffset:String(length)},
             {strokeDasharray:String(length),strokeDashoffset:'0'}],910,delay)
 }
 const effects=new Map()
 function watch(selector,render){
  main.querySelectorAll(selector).forEach((el,i)=>effects.set(el,()=>render(el,i)))
 }
 watch('#arrival .copy h2,#programs h2,#gallery h2,.duet :is(h1,h2),.inner h1,.band h2,.subhead,.hello h2,.empty h2',el=>rise(el))
 watch('.today,.spread4 .copy p,.duet-copy p,.inner .intro>p,.inner .facts,.inner .meeting,.inner .act,.inner .next-event,.inner .qa details,.inner .moment,.inner .post4,.inner .poster,.inner .filters,.inner .ticket,.inner .legal,.inner .after4 .copy p',el=>rise(el,65))
 watch('.photos4 .shot4',(el,i)=>{
  play(el,[{opacity:0,translate:['0 15%','-18% 10%','16% 10%'][i%3],scale:'.92'},
           {opacity:1,translate:'0 0',scale:'1'}],920,110*i)
  play(el.querySelector('img'),[{scale:'1.12'},{scale:'1'}],1250,110*i)
 })
 watch('.photos4 svg path,.thread path',path=>draw(path,180))
 watch('#programs .list article',(el,i)=>{
  const lag=innerWidth>760?i*105:0
  play(el.querySelector('.rule'),[{scale:'0 1',transformOrigin:'left'},{scale:'1 1',transformOrigin:'left'}],820,lag)
  rise(el.querySelector('h3'),lag+70)
  rise(el.querySelector('p'),lag+155)
 })
 watch('.art',svg=>{
  svg.querySelectorAll('path').forEach((path,i)=>{
   if(path.hasAttribute('stroke')&&!path.hasAttribute('stroke-dasharray'))draw(path,i*65)
   else play(path,[{opacity:0,translate:'0 10px'},{opacity:1,translate:'0 0'}],620,i*65)
  })
 })
 watch('.wall button,.duet figure,.inner .cover figure,.inner .rail img,.inner .cal figure,.inner .portrait,.inner .asidephoto,.inner .split>figure,.inner .after4>figure,.inner .cluster img,.inner .photos button,.inner .panorama>img',(el,i)=>{
  const lag=innerWidth>760?(i%3)*95:0
  play(el,[{opacity:0,clipPath:'inset(15% 0 0 0)'},{opacity:1,clipPath:'inset(0)'}],850,lag)
  play(el.matches('img')?el:el.querySelector('img'),[{scale:'1.09'},{scale:'1'}],1150,lag)
 })
 const observer=new IntersectionObserver(entries=>{
  for(const {target,isIntersecting} of entries){
   if(!isIntersecting)continue
   observer.unobserve(target)
   effects.get(target)()
   effects.delete(target)
  }
 },{rootMargin:'0px 0px -5% 0px'})
 for(const el of effects.keys())observer.observe(el)
 function settle(){for(const effect of active)effect.cancel()}
 reduced.addEventListener('change',()=>{if(reduced.matches)settle()})
 main.addEventListener('focusin',settle)
}
