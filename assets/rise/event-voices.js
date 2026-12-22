// Public event memories. Journals and anonymous notes are write-only here.
window.mountEventVoices = function ({page, main, source, en, t, add, diary}) {
  const past = window.programme.past
  const storyPath = page!=='after' && !['home','about','journey'].includes(page)
  const story = storyPath && Object.entries(window.rise.archives).find(([,data])=>data[en?'hrefEn':'href']===location.pathname)
  if(storyPath && !story)return
  const [storyId,meta]=story||[]
  const published=past.find(ev=>ev.id===storyId)
  const event = !story ? window.eventData : {
    ...published, id:storyId, slug:published?.slug||location.pathname.split('/').at(-2),
    title:main.querySelector('h1')?.textContent.trim(), href:location.pathname, state:'after',
    date:meta[en?'dateEn':'date'], location:meta[en?'locationEn':'location'],
    pillar:meta.pillar
  }
  const choices=story?[event,...past.filter(ev=>ev.id!==event.id)]:past
  const home = page === 'home' || page === 'about'
  const archive = ev => window.rise.archives?.[ev.id]
  const title = ev => archive(ev)?.[en ? 'shortTitleEn' : 'shortTitle'] || ev.title
  const local = key => window.riseLink((en ? 'en-' : '') + key)
  const item = (parent, cls, text='', tag='div') => add(parent, tag, text, 'ev-'+cls)
  const srcOf = value => {
    if (!value || typeof value !== 'string') return ''
    try {
      const u = new URL(value,location.origin)
      if (u.origin === location.origin && /^\/(assets|api\/media)\//.test(u.pathname)) return u.href
      if (/^https:\/\//i.test(value) && !u.username && !u.password) return u.href
    } catch {}
    return ''
  }
  const paths={
    prev:'<path d="m15 5-7 7 7 7"/>', next:'<path d="m9 5 7 7-7 7"/>', close:'<path d="m6 6 12 12M6 18 18 6"/>',
   heart:'<path d="M20.5 5.5a5.5 5.5 0 0 0-7.8 0l-.7.7-.7-.7a5.5 5.5 0 0 0-7.8 7.8l8.5 8 8.5-8a5.5 5.5 0 0 0 0-7.8Z"/>',
   warm:'<path d="M4 14a4 4 0 0 1 8 0 4 4 0 0 1 8 0c0 3-4 5-8 8-4-3-8-5-8-8Z"/><path d="M6 6V4m6 2V2m6 4V4" fill="none"/>',
   inspire:'<circle cx="12" cy="12" r="4.6"/><path d="M12 1.5v2M12 20.5v2m-10.5-10.5h2m17 0h2M4.5 4.5 6 6m12 12 1.5 1.5M4.5 19.5 6 18M18 6l1.5-1.5"/>',
   write:'<path d="m15 5 4 4M3 21l5.5-1.5 12-12a2.9 2.9 0 0 0-4-4l-12 12Z"/>',
   arrow:'<path d="M4 12h16m-7-7 7 7-7 7"/>', back:'<path d="M20 12H4m7 7-7-7 7-7"/>',
   photo:'<rect x="3" y="3" width="18" height="18" rx="3"/><circle cx="9" cy="9" r="2"/><path d="m21 15-4-4a2 2 0 0 0-3 0l-9 9"/>',
   album:'<rect x="6" y="3" width="15" height="15" rx="2"/><path d="M3 7v12a2 2 0 0 0 2 2h12m-10-5 5-5 2 2 3-3 4 4"/><circle cx="11" cy="8" r="1"/>',
   pin:'<path d="M20 10c0 5-8 12-8 12S4 15 4 10a8 8 0 0 1 16 0Z"/><circle cx="12" cy="10" r="2.5"/>',
   date:'<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M8 3v4m8-4v4M3 11h18M7 15h4"/>',
   person:'<circle cx="12" cy="7" r="4"/><path d="M4 21v-2a6 6 0 0 1 6-6h4a6 6 0 0 1 6 6v2"/>',
   ticket:'<path d="M3 5h18v5a2 2 0 0 0 0 4v5H3v-5a2 2 0 0 0 0-4Zm12 0v2m0 4v2m0 4v2"/>',
  }
  const icon=k=>'<svg viewBox="0 0 24 24" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" fill="none" aria-hidden="true">'+paths[k]+'</svg>'
  const doodle='<svg class="ev-doodle" viewBox="0 0 74 62" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path stroke-width="3.6" d="M38 55C27 48 4 30 9 17 13 5 27 13 33 30 36 14 51 -1 61 10 72 24 52 43 31 56"/><path stroke-width="3" d="M6 39 1 41m10 5-5 6M64 40l7 3m-12 4 4 6"/></svg>'
  const labels = {heart:t('Ấm lòng','Warm'),warm:t('Đồng cảm','Resonate'),inspire:t('Tiếp sức','Inspire')}
  const moods = {'am-long':labels.heart,'biet-on':t('Biết ơn','Grateful'),'cham-sau':t('Chạm sâu','Moving'),'dang-nho':t('Đáng nhớ','Memorable'),'tiep-suc':labels.inspire}
  const art = (node,key) => node.insertAdjacentHTML('afterbegin',icon(key))
  const button = (parent,cls,label,action,key) => {
    const el = item(parent,cls,label,'button')
    el.type='button'
    el.onclick=action
    if (key) art(el,key)
    return el
  }
  const link = (parent,cls,label,path) => {
    const el=item(parent,cls,label,'a')
    el.href=path
    return el
  }
  const notify = (node,msg) => {
    node.setAttribute('role','status')
    node.textContent=msg
  }
  const countText = n => t(n+' cảm nhận', n+(n===1?' reflection':' reflections'))
  const photoCount = n => t(n+' ảnh', n+(n===1?' photo':' photos'))
  const anchor = en?'reflections':'huong-khi'
  const eventHref = ev => {
    if (/^\/(su-kien|en\/events)\/[a-z0-9-]+\/$/.test(ev.href) && ev.href.startsWith(en?'/en/':'/su-kien/')) return ev.href
    const url=new URL(local('after'),location.origin)
    url.pathname=en?'/en/schedule/':'/lich-hoat-dong/'
    url.searchParams.set('view',en?'en-after':'after')
    url.searchParams.set('eventId',ev.id)
    return url.pathname+url.search
  }

  function modal(name,cls) {
    const dlg=item(document.body,'dialog '+cls,'','dialog')
    dlg.setAttribute('aria-label',name)
    const top=item(dlg,'tools')
    item(top,'modal-title',name,'h2')
    button(top,'close','',()=>dlg.close(),'close').ariaLabel=t('Đóng','Close')
    dlg.addEventListener('close',()=>dlg.remove(),{once:true})
    dlg.onclick=e=>{if(e.target===dlg)dlg.close()}
    return dlg
  }
  const ui={t,add,button,item,notify,modal}
  async function approvedPhotos(albumId){
    if(!albumId)return []
    const {photos}=await live.request('community?view=gallery&album='+encodeURIComponent(albumId))
    return photos.filter(p=>p.public===true&&p.approval_status==='approved')
      .map(p=>({id:p.id,url:photo10(p.id),filter:filter10(p.filters||[100,100])}))
  }
  // No album requests or image editor modules on the timeline until a visitor asks.
  if(page==='journey')return async (archive,albumId,record)=>{
    const grid=modal(t('Tìm ảnh của bạn','Find your photo'),'ev-chooser ev-finder')
    const status=item(grid,'status')
    notify(status,t('Đang mở bộ ảnh…','Opening photos…'))
    grid.showModal()
    try{
      const photos=(archive?.photos||[]).map(url=>({url}))
      const [studio,more]=await Promise.all([
        import('./event-diary.js?v='+window.rise.version),
        approvedPhotos(albumId).catch(err=>{if(!photos.length)throw err;return []})
      ])
      if(!grid.open)return
      photos.push(...more)
      if(!photos.length){notify(status,t('Chưa có ảnh công khai.','No public photos yet.'));return}
      status.remove()
      studio.finder({ui,photos,record,grid})
    }catch{
      if(grid.open)notify(status,t('Chưa mở được bộ ảnh. Bạn hãy mở lại để thử thêm lần nữa.','Could not load photos. Reopen to try again.'))
    }
  }
  function view(photos,index,name,onClose,share) {
    const dlg=modal(name,'ev-viewer')
    const stage=item(dlg,'stage')
    const frame=item(stage,'frame')
    const controls=item(dlg,'pager')
    const prev=button(controls,'round','',()=>step(-1),'prev')
    prev.ariaLabel=t('Ảnh trước','Previous photo')
    const counter=item(controls,'counter')
    const next=button(controls,'round','',()=>step(1),'next')
    next.ariaLabel=t('Ảnh sau','Next photo')
    prev.disabled=next.disabled=photos.length===1
    if(share){
      const send=button(controls,'viewer-share',t('Tạo ảnh','Make a card'),()=>share(index),'photo')
      counter.after(send)
    }
    dlg.addEventListener('close',()=>onClose?.(index),{once:true})
    frame.classList.add('photo-frame')
    const image=add(frame,'img')
    const reset=window.bindPhotoGestures?.(image,step)
    const failure=item(frame,'error')
    function step(n) {
      reset?.()
      index=(index+n+photos.length)%photos.length
      const photo=photos[index]
      frame.querySelector('video')?.remove()
      image.hidden=!!photo.video
      const media=photo.video?add(frame,'video'):image
      if (photo.video)media.controls=true
      else media.alt=name+' · '+(index+1)
      failure.textContent=''
      media.onerror=()=>{failure.textContent=t('Chưa tải được ảnh này.','Unable to load this photo.')}
      media.style.filter=photo.filter||''
      media.src=photo.url
      notify(counter,(index+1)+' / '+photos.length)
    }
    dlg.onkeydown=e=>{
      if (e.target.tagName!=='VIDEO' && ['ArrowLeft','ArrowRight'].includes(e.key)) {
        e.preventDefault()
        step(e.key==='ArrowRight'?1:-1)
      }
    }
    let start
    if(!reset)stage.ontouchstart=e=>{start=e.touches[0].clientX}
    if(!reset)stage.ontouchend=e=>{
      const dx=e.changedTouches[0].clientX-start
      if(Math.abs(dx)>55 && e.target.tagName!=='VIDEO')step(dx<0?1:-1)
    }
    step(0)
    dlg.showModal()
  }
  function thumbnail(parent,photos,index,name,label='') {
    const photo=photos[index]
    const tile=button(parent,'image','',()=>view(photos,index,name))
    const badge=photo.video?'Video':label
    tile.ariaLabel=(badge?badge+' · ':'')+t('Xem','View')+' · '+name+' · '+(index+1)+' / '+photos.length
    const media=add(tile,photo.video?'video':'img')
    if(photo.video){media.preload='metadata';media.muted=true;media.playsInline=true}
    else {media.alt=name;media.loading='lazy';media.decoding='async';media.referrerPolicy='no-referrer'}
    media.onerror=()=>{
      tile.hidden=true
      if(parent.classList.contains('ev-album')){
        const left=parent.querySelectorAll('.ev-image:not([hidden])').length
        parent.hidden=!left
        parent.dataset.tiles=left
      }
    }
    media.src=photo.url
    if(photo.filter)media.style.filter=photo.filter
    if(badge)art(item(tile,'badge',badge,'span'),'album')
    return tile
  }
  function avatar(parent,p) {
    const wrap=item(parent,'avatar','','span')
    wrap.setAttribute('aria-hidden','true')
    const initials=()=>{wrap.textContent=(p.authorName||'').trim().split(/\s+/).slice(0,2).map(x=>x[0]).join('').toUpperCase()}
    const src=srcOf(p.authorAvatarUrl)
    if(!src)return initials()
    const img=add(wrap,'img')
    img.alt='';img.referrerPolicy='no-referrer';img.loading='lazy';img.onerror=initials;img.src=src
  }
  function details(parent,ev,full) {
    const facts=item(parent,'facts')
    const fact=(k,text)=>{
      if(!text)return
      const row=add(facts,'div')
      art(row,k)
      if(k==='pin'){
        const a=link(row,'map',text,'https://www.google.com/maps/search/?api=1&query='+encodeURIComponent(text))
        a.target='_blank';a.rel='noopener noreferrer'
      }else add(row,'span',text)
    }
    fact('pin',ev.location)
    if(full&&ev.host){const langTag=(en||!/^tiếng việt$/i.test(String(ev.language||'').trim()))?ev.language:'';fact('person',[t('Người đón','Host')+' · '+ev.host,langTag].filter(Boolean).join(' · '))}
  }
  function cover(ev){
    const url=srcOf(ev.image)
    return url && !url.endsWith('/assets/images/activity-workshop.jpg')?[{url}]:[]
  }
  function album(ev,parent,compact) {
    const area=item(parent,'album')
    const fixed=(archive(ev)?.photos||[]).map(url=>({url}))
    function paint(photos){
      if(!photos.length)photos=cover(ev)
      area.hidden=!photos.length
      area.replaceChildren()
      const n=Math.min(photos.length,compact?1:3)
      area.dataset.tiles=n
      for(let i=0;i<n;i++)thumbnail(area,photos,i,ev.title,i===0?photoCount(photos.length):'')
    }
    paint(fixed)
    if(ev.albumId){
      approvedPhotos(ev.albumId).then(approved=>{
        if(approved.length)paint([...fixed,...approved])
      }).catch(()=>{}) // Never substitute a different gathering's photos.
    }
    return area
  }
  function post(list,p,updateTotal) {
    const card=item(list,'post','','article')
    const by=item(card,'by')
    const person=item(by,'person')
    avatar(person,p)
    const who=add(person,'div')
    add(who,'strong',p.authorName||t('Người tham dự','Participant'))
    const meta=item(who,'meta')
    if(p.authorOrg)meta.append(p.authorOrg)
    if(p.createdAt && Number.isFinite(Date.parse(p.createdAt))){
      if(p.authorOrg)meta.append(' · ')
      const date=new Date(p.createdAt)
      const stamp=add(meta,'time',date.toLocaleDateString(en?'en-GB':'vi-VN',{year:'numeric',month:'2-digit',day:'2-digit',timeZone:'Asia/Ho_Chi_Minh'}))
      stamp.dateTime=date.toISOString()
    }
    if(Object.hasOwn(moods,p.mood))item(by,'mood',moods[p.mood],'span')
    const copy=item(card,'copy')
    const text=item(copy,'prose')
    const content=p.content||p.pullQuote||''
    const limit=home?142:224
    const first=content.slice(0,limit).replace(/\s+\S*$/,'').trimEnd()
    const last=Math.max(first.lastIndexOf('. '),first.lastIndexOf('\n')-1)
    const excerpt=last>limit*.55?first.slice(0,last+1):first+'…'
    // A participant's own words stay in the submitted language, including on /en/.
    const words=add(text,'span',content.length>limit?excerpt:content)
    words.translate=false
    words.dir='auto'
    if(content.length>limit){
      text.append(' ')
      const read=button(text,'read',t('Đọc tiếp','Read more'),()=>{
        const expand=read.getAttribute('aria-expanded')==='false'
        words.textContent=expand?content:excerpt
        read.setAttribute('aria-expanded',String(expand))
        read.textContent=expand?t('Thu gọn','Show less'):t('Đọc tiếp','Read more')
        if(!expand&&by.getBoundingClientRect().top<0)by.scrollIntoView({block:'center'})
      })
      read.setAttribute('aria-expanded','false')
    }
    const media=(p.photoUrls?.length?p.photoUrls:[p.photoUrl]).map(srcOf).filter(Boolean)
      .map(url=>({url,video:/[?&]kind=video|\.(mp4|mov|webm)(\?|$)/i.test(url)}))
    if(media.length)thumbnail(copy,media,0,p.authorName,media.length>1?String(media.length):'')
    const reactions=item(card,'reactions')
    const error=item(card,'error')
    const controls=new Map()
    const refresh=()=>{
      for(const [key,btn] of controls){
        const n=Number(p.reactions?.[key]??(key==='heart'?p.heartCount:0))||0
        btn.lastChild.textContent=String(n)
        btn.setAttribute('aria-pressed',String(p.myReaction===key))
      }
    }
    for(const key of p.supportsReactions===false?['heart']:Object.keys(labels)){
      const btn=button(reactions,'react ev-'+key,'',async()=>{
        if(reactions.getAttribute('aria-busy')==='true')return
        reactions.setAttribute('aria-busy','true')
        error.textContent=''
        try {
          const result=await live.request('reflections/'+encodeURIComponent(p.id)+'/heart',{reaction:key})
          if(!result.reactions)throw Error()
          const delta=result.heartCount-p.heartCount
          Object.assign(p,result)
          refresh()
          updateTotal(delta)
        }catch{
          notify(error,t('Chưa gửi được cảm xúc. Vui lòng thử lại.','Unable to send your reaction. Please retry.'))
        }finally{reactions.removeAttribute('aria-busy')}
      },key)
      add(btn,'span',labels[key])
      add(btn,'b')
      controls.set(key,btn)
    }
    refresh()
  }
  function write(parent,ev){
    const btn=button(parent,'primary ev-write','',()=>compose(ev),'write')
    btn.ariaLabel=t('Viết cảm nhận','Write a reflection')
    add(btn,'span',btn.ariaLabel)
  }
  function guestbook(ev,root,summary,jump){
    const list=item(root,home?'list':'wall')
    const status=item(root,'status')
    let offset=0,total=0,hearts=0
    const seen=new Set()
    const stack=item(summary,'stack')
    const totals=item(summary,'totals','','span')
    totals.setAttribute('aria-live','polite')
    function update(delta){
      hearts+=delta
      totals.textContent=countText(total)+' · '+t(hearts+' lượt cảm xúc',hearts+(hearts===1?' reaction':' reactions'))
      if(jump)jump.querySelector('span').textContent=countText(total)
    }
    async function load(){
      notify(status,t('Đang tải cảm nhận…','Loading reflections…'))
      try{
        const res=await live.request('reflections?slug='+encodeURIComponent(ev.slug)+(home?'&featured=1&limit=3':'&limit=12&offset='+offset))
        if(!Array.isArray(res.items))throw Error()
        const approved=res.items.filter(p=>p.status==='approved'&&p.activitySlug===ev.slug)
        total=res.total??approved.length
        hearts=res.totalHearts??approved.reduce((sum,p)=>sum+p.heartCount,0)
        for(const p of approved){
          if(seen.has(p.id))continue
          seen.add(p.id)
          if(home && p.supportsReactions===false) pinned.get(p.id)?.remove()
          if(stack.childElementCount<4)avatar(stack,p)
          post(list,p,update)
        }
        offset+=res.items.length
        status.replaceChildren()
        if(!seen.size){
          if(home)root.closest('.ev-spread').remove()
          else notify(status,t('Chưa có cảm nhận công khai. Bạn có thể viết bài đầu tiên.','No public reflections yet. You can write the first one.'))
          return
        }
        update(0)
        if(home)link(status,'more',t('Đọc cả '+total+' cảm nhận','Read all reflections')+' →',eventHref(ev)+'#'+anchor)
        else if(offset<total&&res.items.length)button(status,'outline',t('Xem thêm cảm nhận','More reflections'),load)
      }catch{
        notify(status,t('Chưa tải được cảm nhận. ','Unable to load reflections. '))
        button(status,'link',t('Thử lại','Try again'),load)
      }
    }
    return load()
  }
  function recap(){
    if(!event)return
    const data=archive(event)
    const text=data?.diary
    const name=text?.[en?'titleEn':'title']||title(event)
    const article=story&&main.querySelector('.reading')
    const author=page==='article'&&main.querySelector('.jr-byline strong, .essay .stamp span:last-child')?.textContent
    const place=en&&data?.locationEn?data.locationEn:event.location
    const date=event.date.replace(/^.*?,\s*/,'')
    const key=event.albumId||data?.key||event.id
    const withAlbum=target=>{
      const url=new URL(local(target),location.origin)
      url.searchParams.set('album',key)
      return url.href
    }
    main.replaceChildren()
    const shell=item(main,'detail')
    const toolbar=item(shell,'toolbar')
    const back=link(toolbar,'back',t('Hành trình','Stories'),local('journey'))
    art(back,'back')
    const hero=item(shell,'hero','','section')
    const copy=add(hero,'div')
    item(copy,'eyebrow',event.pillar+'　·　'+[date,event.time].filter(Boolean).join('　·　'))
    item(copy,'title',name,'h1')
    details(copy,{...event,location:place},true)
    const publicPhotos=(data?.photos||[]).map(url=>({url}))
    let reel
    const record={title:name,pillar:event.pillar||data?.pillar,date,location:place,slug:event.slug,path:event.href}
    const send=diary?.sharing({parent:toolbar,ui,photos:publicPhotos,selected:()=>reel?.selected()||0,record})
    if(diary){
      reel=diary.filmstrip({parent:shell,photos:publicPhotos,name,ui,open:view,share:send,
        find:()=>diary.finder({ui,photos:publicPhotos,record})})
      if(event.albumId){
        approvedPhotos(event.albumId).then(photos=>{
          publicPhotos.push(...photos)
          reel.refresh()
        }).catch(()=>{}) // Curated frames remain usable if the live album is offline.
      }
    }else album(event,hero,false)
    const actions=item(shell,'actions')
    const jump=button(actions,'outline','',()=>voices.scrollIntoView(),'heart')
    add(jump,'span',t('Cảm nhận','Reflections'))
    const contribute=link(actions,'link',t('Góp ảnh','Add photos'),withAlbum('upload'))
    art(contribute,'photo')
    if(data?.albumView)link(actions,'link',t('Xem bộ ảnh','Full album'),local(data.albumView))
    link(actions,'link',t('Đề nghị gỡ ảnh','Request removal'),withAlbum('remove'))
    const note=item(shell,'journal','','section')
    item(note,'eyebrow',t('Nhật ký buổi gặp','Gathering journal'))
    if(article){
      if(author)item(note,'byline',author)
      note.append(article)
    }else{
      const lines=text?.[en?'textEn':'text']||event.summary
      for(const line of [].concat(lines||[]))item(note,'paragraph',line,'p')
      if(!lines)note.remove()
    }
    const voices=item(shell,'voices','','section')
    voices.id=anchor
    const head=item(voices,'heading')
    const intro=add(head,'div')
    item(intro,'subtitle',t('Cảm nhận','Reflections'),'h2')
    const summary=item(intro,'social')
    write(head,event)
    guestbook(event,voices,summary,jump).then(()=>{
      if(['#huong-khi','#reflections','#activity-guestbook'].includes(location.hash))voices.scrollIntoView()
    })
    link(shell,'back',t('Lịch hoạt động','Events'),local('schedule'))
  }
  const pinned=new Map()
  function feature(){
    const events=past.filter(ev=>ev.hasReflections).slice(0,2)
    const block=item(main,'home','','section')
    block.id=anchor
    const head=item(block,'heading')
    const heading=item(head,'title',t('Sau buổi gặp','After the gathering'),'h2')
    heading.insertAdjacentHTML('beforeend',doodle)
    if(past.length)write(head,events[0]||past[0])
    for(const ev of events){
      const spread=item(block,'spread')
      const info=item(spread,'event')
      album(ev,info,true)
      item(info,'eyebrow',ev.pillar+' / '+ev.date.replace(/^.*?,\s*/,''))
      item(info,'subtitle',title(ev),'h3')
      details(info,ev,false)
      const summary=item(info,'social')
      link(info,'outline',t('Chi tiết sự kiện','Event details')+' →',eventHref(ev))
      guestbook(ev,add(spread,'div'),summary)
    }
    // Keep every SSR pin until the very same entry appears in a loaded preview.
    for(const el of source.querySelectorAll('.testimonial-card')){
      const card=el.cloneNode(true)
      card.querySelector('.testimonial-quote')?.setAttribute('translate','no')
      pinned.set(card.dataset.testimonialId,card)
      block.append(card)
    }
    if(!events.length&&!pinned.size)block.remove()
    else if(location.hash==='#'+anchor)block.scrollIntoView()
  }
  function compose(selected) {
    const dlg=modal(t('Viết cảm nhận','Write a reflection'),'ev-composer')
    const form=add(dlg,'form')
    const fields=add(form,'fieldset')
    const field=(parent,label,tag,type)=>{
      const wrap=add(parent,'label',label)
      const control=add(wrap,tag)
      if(type)control.type=type
      control.required=true
      return control
    }
    const choose=field(fields,t('Buổi gặp','Gathering'),'select')
    for(const ev of choices)choose.add(new Option(ev.title,ev.id,false,ev.id===selected.id))
    const text=field(fields,t('Cảm nhận của bạn','Your reflection'),'textarea')
    text.rows=4;text.maxLength=1500
    const mode=field(fields,t('Chia sẻ với','Share with'),'select')
    mode.add(new Option(t('Chỉ mình tôi','Only me'),'private'))
    mode.add(new Option(t('Ban tổ chức · Ẩn danh','Organisers · Anonymous'),'anonymous'))
    mode.add(new Option(t('Công khai sau khi duyệt','Public after approval'),'public'))
    const hint=item(fields,'hint')
    const auth=item(fields,'auth','','fieldset')
    const account=field(auth,t('Email hoặc số điện thoại','Email or phone'),'input','text')
    account.autocomplete='username'
    const password=field(auth,t('Mật khẩu','Password'),'input','password')
    password.autocomplete='current-password'
    const trap=add(fields,'input')
    trap.hidden=true;trap.name='website';trap.autocomplete='off';trap.tabIndex=-1
    const attach=item(fields,'attach','','label')
    const fileButton=item(attach,'outline',t('Chọn ảnh · Tối đa 7','Choose up to 7 photos'),'span')
    art(fileButton,'photo')
    const files=add(attach,'input')
    files.type='file';files.multiple=true;files.accept='image/jpeg,image/png,image/webp'
    const thumbs=item(fields,'thumbs')
    const submit=item(fields,'primary','','button')
    submit.type='submit'
    const output=item(form,'message','','output')
    output.setAttribute('aria-live','polite')
    const urls=[],uploaded=new WeakMap()
    const clear=()=>{for(const u of urls.splice(0))URL.revokeObjectURL(u);thumbs.replaceChildren()}
    dlg.addEventListener('close',clear,{once:true})
    files.onchange=()=>{
      clear();output.textContent=''
      if(files.files.length>7){
        files.value=''
        notify(output,t('Bạn có thể chọn tối đa 7 ảnh.','Choose up to 7 photos.'))
        return
      }
      for(const file of files.files){
        const url=URL.createObjectURL(file)
        urls.push(url)
        const img=add(thumbs,'img')
        img.alt=file.name;img.src=url
      }
    }
    let member=null,ready=false
    function update(){
      const pub=mode.value==='public',anon=mode.value==='anonymous'
      attach.hidden=thumbs.hidden=!pub
      files.disabled=!pub
      text.minLength=pub?12:1
      auth.hidden=auth.disabled=anon||!!member||!ready
      hint.textContent=pub?t('Bài từ 12 ký tự. Sau khi duyệt, mọi người sẽ thấy tên, ảnh đại diện, nội dung và ảnh bạn gửi.','Write at least 12 characters. After approval, your name, avatar, text and photos will be public.'):
        anon?t('Chỉ ban tổ chức đọc được. Để giữ ẩn danh, bạn đừng ghi thông tin cá nhân.','Only the organisers can read this. Leave out identifying details to remain anonymous.'):
        t('Chỉ bạn đọc được trong nhật ký cá nhân.','Only you can read this in your journal.')
      submit.disabled=!ready&&!anon
      submit.textContent=anon?t('Gửi ẩn danh','Send anonymously'):!ready?t('Đang kiểm tra…','Checking…'):!member?t('Đăng nhập để viết','Sign in to write'):pub?t('Gửi để duyệt','Submit for review'):t('Lưu vào nhật ký','Save to journal')
    }
    mode.onchange=()=>{output.textContent='';update()}
    update()
    live.request('member/auth/status').then(res=>{member=res.member}).catch(()=>{}).finally(()=>{ready=true;update()})
    form.onsubmit=async e=>{
      e.preventDefault()
      if(fields.disabled||trap.value||!text.value.trim())return
      const ev=choices.find(ev=>ev.id===choose.value)
      if(!ev)return
      const kind=mode.value
      const value=text.value.trim()
      const images=Array.from(files.files)
      fields.disabled=true
      notify(output,t('Đang xử lý…','Working…'))
      let done=false
      try{
        if(kind!=='anonymous'&&!member){
          const result=await live.request('member/auth/login',{identifier:account.value.trim(),password:password.value})
          member=result.member
          password.value=''
          update()
          notify(output,t('Đã đăng nhập. Kiểm tra lựa chọn chia sẻ trước khi gửi.','Signed in. Check your sharing choice before submitting.'))
          return
        }
        if(kind==='public'){
          if(value.length<12)throw new Error(t('Bạn viết thêm cho đủ 12 ký tự nhé.','Please write at least 12 characters.'))
          const existing=await live.request('reflections?limit=1&slug='+encodeURIComponent(ev.slug))
          if(existing.myReflection){
            notify(output,t('Bạn đã gửi một cảm nhận cho buổi này.','You already submitted a reflection for this gathering.'))
            return
          }
          const photoUrls=[]
          for(const file of images){
            if(!uploaded.has(file)){
              const encoded=await holaAttachment(file)
              const raw=atob(encoded.split(',')[1])
              const bytes=Uint8Array.from(raw,c=>c.charCodeAt(0))
              const data=new FormData()
              data.append('file',new Blob([bytes],{type:'image/jpeg'}),'photo.jpg')
              uploaded.set(file,(await live.request('reflections/media',data)).url)
            }
            photoUrls.push(uploaded.get(file))
          }
          await live.request('reflections',{activitySlug:ev.slug,content:value,photoUrls,website:trap.value})
        }else{
          // No identity or attachment is included in anonymous submissions.
          await live.request('community',{kind,values:[ev.albumId||archive(ev)?.key||ev.id,value],website:trap.value})
        }
        done=true
        fields.remove()
        clear()
        notify(output,kind==='public'?t('Đã gửi cảm nhận. Bài sẽ xuất hiện sau khi được duyệt.','Your reflection is awaiting approval.'):
          kind==='private'?t('Đã lưu vào nhật ký riêng.','Saved to your private journal.'):t('Đã gửi ẩn danh cho ban tổ chức.','Sent anonymously to the organisers.'))
        button(form,'primary',t('Đóng','Close'),()=>dlg.close()).focus()
      }catch(err){
        if(err.status===401&&kind!=='anonymous'){member=null;update()}
        notify(output,en?'Unable to complete this. Check your entries and try again.':err.message||'Chưa gửi được. Kiểm tra ảnh và thử lại.')
      }finally{if(!done)fields.disabled=false}
    }
    dlg.showModal()
  }
  if(home)feature()
  else if(page==='after'||story)recap()
}
