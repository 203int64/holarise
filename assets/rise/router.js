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
 const launcher=add(document.body,'button','','ask-launch')
 launcher.setAttribute('aria-label',t('Hỏi Hola hoặc góp ý','Ask Hola or send feedback'))
 launcher.innerHTML='<svg width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7"><path d="M4 20v-14a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H8Z"/><path d="M8 9h8M8 12h5"/></svg>'
 const panel=add(document.body,'dialog','','ask-panel')
 panel.setAttribute('aria-label',launcher.getAttribute('aria-label'))
 launcher.onclick=()=>panel.showModal()
 const close=add(panel,'button','×','dismiss')
 close.setAttribute('aria-label',t('Đóng','Close'))
 close.onclick=()=>panel.close()
 const tabs=add(panel,'div','','ask-tabs')
 const ask=add(tabs,'button',t('Hỏi Hola · AI','Ask Hola · AI'))
 const feedback=add(tabs,'button',t('Góp ý','Feedback'))
 const form=add(panel,'form'),input=add(form,'textarea'),trap=add(form,'input')
 trap.hidden=true;trap.name='website'
 input.required=true;input.rows=4
 const send=add(form,'button',t('Gửi','Send'),'go')
 const result=add(form,'output')
 result.setAttribute('aria-live','polite')
 const resources=add(form,'div','','ask-resources')
 const drafts=['',''],responses=['',''],history=[]
 function showResources(data){
  resources.replaceChildren()
  const seen=new Set()
  for(const item of [...(data.citations||[]),...(data.suggestedLinks||[])]){
   if(!item?.label||!item.href)continue
   let url
   try{url=new URL(item.href,location.origin)}catch{continue}
   if(url.origin!==location.origin&&url.origin!=='https://zalo.me')continue
   if(!['http:','https:'].includes(url.protocol)||seen.has(url.href))continue
   seen.add(url.href)
   add(resources,'a',item.label).href=url.href
  }
  for(const question of data.followUps||[]){
   const next=add(resources,'button',question)
   next.type='button'
   next.onclick=()=>{
    if(mode||send.disabled)return
    input.value=question
    form.requestSubmit()
   }
  }
 }
 let mode=0
 function switchTo(i){
  drafts[mode]=input.value;mode=i
  ask.setAttribute('aria-pressed',String(!i))
  feedback.setAttribute('aria-pressed',String(!!i))
  input.value=drafts[i];result.textContent=responses[i];resources.hidden=!!i;form.scrollTop=0
  input.placeholder=i?t('Bạn muốn HolaRise cải thiện điều gì?','What could we improve?'):t('Bạn muốn hỏi gì về HolaRise?','What would you like to know about HolaRise?')
  input.setAttribute('aria-label',input.placeholder)
  input.minLength=i?8:2;input.maxLength=500
 }
 ask.onclick=()=>switchTo(0);feedback.onclick=()=>switchTo(1);switchTo(0)
 form.onsubmit=async e=>{
  e.preventDefault()
  const message=input.value.trim(), i=mode,lang=en?'en':'vi',website=trap.value
  if(send.disabled||message.length<input.minLength)return
  send.disabled=input.disabled=feedback.disabled=ask.disabled=true
  if(!i)resources.replaceChildren()
  result.textContent=t('Đang gửi…','Sending…')
  try{
   const data=i?await live.request('registrations',{source:'feedback',note:message,role:t('Góp ý','Feedback'),lang,website}):await live.request('chat/assistant',{message,lang,website,pageUrl:location.pathname,history,stream:false})
   if(!i&&data.reply){
    history.push({role:'user',text:message},{role:'model',text:data.reply})
    if(history.length>8)history.splice(0,2)
    showResources(data)
   }
   responses[i]=i?t('Cảm ơn bạn đã góp ý.','Thank you for your feedback.'):data.reply
   drafts[i]=''
   if(mode===i)input.value=''
  }catch(err){responses[i]=err.message}
  finally{
   send.disabled=input.disabled=feedback.disabled=ask.disabled=false
   result.textContent=responses[mode]
   if(panel.open)form.scrollTop=Math.max(0,result.offsetTop-6)
  }
 }
}
