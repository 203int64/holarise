// Attach only data and interactions to the approved page. All strings from D1 are text.
const label10={resolved:'Xử lý hộp thư',chat:'Tin nhắn',remove:'Gỡ ảnh',reset:'Hỗ trợ tài khoản',contact:'Liên hệ',feedback:'Góp ý',partner:'Hợp tác',accepted:'Đã nhận thành viên',declined:'Chưa nhận thành viên',tasks:'Công việc',resources:'Nguồn lực',moderate:'Duyệt ảnh',permissions:'Mời cộng tác',accept:'Nhận ca',revoke:'Thu hồi quyền',edit:'Chỉnh ảnh'}
const account10=['account','member','apply','card','pending','history','profile']
const ops10=['tasks','rsvps','settings','members','staffmail','log','posts','permissions','resources','events','metrics','admin','editor']
const media10=['vault','moderate','edit']
const restricted10=k=>[...account10,...ops10,...media10,'checkin','shift'].includes(k)||(k==='invite'&&session9.editId&&session9.draft)
const read10=(view,signal)=>window.live.request('community?view='+view+(window.eventId?'&eventId='+encodeURIComponent(window.eventId):''),undefined,'GET',signal)
// Album access is optional on the public timeline. Never delay the calendar
// indefinitely or infer access to a private album from a missing session.
async function journeySession10(){
 const controller=new AbortController()
 const timer=setTimeout(()=>controller.abort(),3200)
 try{return await read10('session&albums=1',controller.signal)}
 catch(error){
  if(!controller.signal.aborted)throw error
  return {albums:[],events:[]}
 }finally{clearTimeout(timer)}
}
const write10=(kind,...values)=>window.live.request('community',{kind,values,eventId:window.eventId||live.event})

function clearProfile10(){
 session9.booked=false
 for(const key of Object.keys(sessionStorage))if(key.startsWith('rise.'))sessionStorage.removeItem(key)
}
function field10(form,title,type,value='',required=true){
 const label=document.createElement('label')
 label.textContent=title
 const el=document.createElement(Array.isArray(type)?'select':'input')
 if(Array.isArray(type))for(const [key,text] of type)el.add(new Option(text,key))
 else el.type=type
 if(value)el.value=value
 el.required=required;label.append(el)
 form.querySelector('button').before(label)
 return el
}
function albumKey10(album){
 if(/^alb-auto-/.test(album.id))return album.id
 const text=[album.id,album.event_id,album.slug,album.title].join(' ').normalize('NFD').replace(/\p{M}/gu,'').toLowerCase()
 if(/music[- ]?space/.test(text))return 'music'
 if(/nui[- ]luot/.test(text))return 'hill'
 if(/cuoc[- ]doi[- ]cua[- ]cha/.test(text))return 'father'
 if(/cua[- ]me|holaheart-first-event/.test(text))return 'mother'
 return album.id
}
function selectAlbum10(albums,key){
 return albums.find(a=>a.id===key||a.event_id===key||a.slug===key||albumKey10(a)===key)
}
function eventTitle10(event,original){
 if(document.documentElement.lang!=='en')return event?.title||original
 return event?.title_en||['Gathering',event?.date].filter(Boolean).join(' · ')
}
function albumTitle10(album,events,labels){
 if(document.documentElement.lang!=='en')return album.title
 return labels?.get(albumKey10(album))||events.find(ev=>ev.id===album.event_id)?.title_en||['Photo album',album.event_date].filter(Boolean).join(' · ')
}
function bindAlbum10(doc,k,s){
 const select=doc.querySelector('[data-event-select]')
 if(!select)return
 const albums=k==='media'&&s.albums.some(x=>x.edit)?s.albums.filter(x=>x.edit):s.albums
 const labels=new Map(Array.from(select.options,option=>[option.value,option.text]))
 const current=selectAlbum10(albums,window.context||select.value)
 select.replaceChildren(...albums.map(a=>{const option=new Option(albumTitle10(a,s.events,labels),a.id);option.dataset.alias=albumKey10(a);return option}))
 if(current)select.value=current.id
 else if(k==='upload'&&window.context){
  const msg=doc.documentElement.lang==='en'?'Album unavailable · Choose an album':'Chưa mở được bộ ảnh · Chọn bộ ảnh'
  select.prepend(new Option(msg,'',true,true))
  select.value=''
 }
 select.required=true
 const preview=doc.querySelector('.strip7')
 function refresh(){
  const album=selectAlbum10(s.albums,select.value)
  if(!album)return
  window.context=album.id
  if(preview)preview.hidden=!['mother','father','music','hill'].includes(albumKey10(album))
 }
 select.addEventListener('change',refresh);select.dispatchEvent(new Event('change'))
 if(k==='media'){
  const form=select.form
  form.querySelector('input:not([name=website])')?.closest('label')?.remove()
  if(!s.albums.some(x=>x.edit)){
   field10(form,'Email hoặc số điện thoại','text')
   field10(form,'Mật khẩu','password')
   field10(form,'Mã truy cập kho ảnh','password')
  }
 }
}
function editor10(doc){
 const form=doc.querySelector('main form'), draft=session9.draft||[]
 field10(form,'Chương trình',['HolaConnect','HolaHeart','HolaGreen'].map(x=>[x,x]))
 field10(form,'Giờ kết thúc','time')
 field10(form,'Liên kết nhóm Zalo','url','',false)
 const fields=form.querySelectorAll('input:not([name=website]),select')
 fields[3].min=0;fields[5].min=1;fields[5].max=5000
 fields[7].minLength=8;fields[7].maxLength=360
 fields.forEach((el,i)=>{if(draft[i]!=null)el.value=draft[i]})
 form.querySelector('button').textContent='Lưu nháp và xem thư mời'
 doc.querySelector('.poster p').textContent='Xác nhận địa điểm, sức chứa và người đón trước khi đăng.'
}
async function publish10(doc){
 const path='admin/events/'+encodeURIComponent(session9.editId)
 const {item}=await live.request(path)
 if(item.status!=='draft')return go('events')
 const [title,when,location,fee,host,,language,summary,,end]=session9.draft
 doc.querySelector('.intro h1').textContent=title
 doc.querySelector('.intro small').textContent='Bản nháp · Chưa mở đăng ký'
 if(item.title!==title||item.date!==when.slice(0,10)||item.location!==location||item.summary!==summary){
  throw new Error('Bản nháp đã thay đổi. Hãy mở lại từ danh sách hoạt động.')
 }
 const lines=[when.replace('T',' · ')+' – '+end,location,fee+' đồng · '+language,'Người đón · '+host,summary]
 doc.querySelectorAll('.facts > *, .invitebody p').forEach((el,i)=>{el.textContent=lines[i]||''})
 const target=doc.querySelector('.invitebody .act')
 target.replaceChildren()
 button10(target,'Đăng thư mời',()=>dialog10(doc,'Đăng thư mời',title+' · '+lines[0],[['Xác nhận đăng',async()=>{
  await live.request(path,{status:'published'},'PUT')
  delete session9.draft;delete session9.editId
  window.programme?.select(item.id);go('events')
 }]]),'go')
 button10(target,'Chỉnh sửa',()=>go('editor'))
}
function email10(doc,event){
 const path='admin/events/'+encodeURIComponent(event.id)+'/send-email'
 for(const [label,templateType,audience] of [['Xem thư nhắc lịch','event_reminder','active'],['Xem thư cảm ơn','event_thankyou','attended']]){
  button10(doc.querySelector('main .intro'),label,async()=>{
   const args={templateType,audience,lang:'vi'}
   const result=await live.request(path,{...args,mode:'preview'})
   const actions=result.pendingCount?[['Gửi cho '+result.pendingCount+' người',async()=>{
    const response=await live.request(path,{...args,mode:'send_all'})
    const out=doc.createElement('p');out.textContent=response.message;doc.querySelector('main .intro').append(out)
   }]]:[]
   dialog10(doc,result.preview.subject,result.preview.text+' · '+result.pendingCount+' người chưa nhận thư.',actions)
  })
 }
}
const filter10=([light,contrast])=>'brightness('+Number(light)+'%) contrast('+Number(contrast)+'%)'
const photo10=id=>'/api/community?view=photo&id='+encodeURIComponent(id)
function button10(node,title,action,cls='textlink'){
 const el=node.ownerDocument.createElement('button')
 el.type='button';el.className=cls;el.textContent=title
 el.onclick=async e=>{
  e.preventDefault();el.disabled=true
  try{await action(el)}catch(err){el.textContent=document.documentElement.lang==='en'?'Please try again.':err.message}finally{el.disabled=false}
 }
 node.append(el)
 return el
}
function dialog10(doc,title,detail,actions=[]){
 const dlg=doc.querySelector('dialog')
 dlg.addEventListener('close',()=>dlg.querySelectorAll('[data-decision]').forEach(el=>el.remove()),{once:true})
 dlg.querySelectorAll('[data-decision]').forEach(el=>el.remove())
 dlg.querySelector('h3').textContent=title
 dlg.querySelector('p').textContent=detail
 dlg.querySelector('img').style.display='none'
 for(const [label,action] of actions){
  const btn=button10(dlg,label,async()=>{await action();dlg.close()},'go')
  btn.dataset.decision=''
  Object.assign(btn.style,{position:'static',width:'auto',borderRadius:'var(--pill)',font:'var(--text-button)',margin:'8px 8px 0 0',padding:'8px 18px'})
 }
 if(!dlg.open)dlg.showModal()
}
async function gallery10(doc,k,album,section,clear=false){
 const q=sel=>doc.querySelector(sel)
 const queue=['moderate','edit'].includes(k)
 const photos=(await read10('gallery&album='+encodeURIComponent(album)+(queue?'&queue=1':''))).photos
 if(!doc.defaultView)return
 if(queue){
  const pic=photos[0],img=q('main .split img')
  if(!pic){
   q('main .split').replaceChildren(k==='edit'?'Chưa có ảnh trong hàng chờ để chỉnh sửa.':'Chưa có ảnh chờ duyệt.')
   button10(q('main .split'),'Về kho ảnh',()=>go('vault'))
   return
  }
  img.removeAttribute('srcset');img.src=photo10(pic.id);img.style.filter=filter10(pic.filters)
  doc.body.dataset.reviewId=pic.id
  if(k==='edit'){
   q('main .split [data-go=vault]').textContent='Lưu ảnh'
   const inputs=[q('#light'),q('#contrast')]
   inputs.forEach((el,i)=>el.value=pic.filters[i])
   doc.defaultView.addEventListener('click',async e=>{
    if(!e.target.closest('main .split [data-go="vault"]'))return
    e.preventDefault();e.stopImmediatePropagation()
    try{
     await write10('edit',pic.id,...inputs.map(el=>+el.value))
     go(live.session.staff?'moderate':'vault')
    }catch(err){dialog10(doc,'Chưa lưu ảnh',err.message)}
   },true)
  }else button10(q('main form'),'Từ chối ảnh',()=>dialog10(doc,'Từ chối ảnh','Ảnh sẽ được rút khỏi danh sách chờ.',[['Xác nhận',async()=>{await write10('moderate',pic.id,'reject');go('moderate')}]]))
  return
 }
 const grid=section?.querySelector('.photos')
 if(!grid)return
 const tile=grid.querySelector('button[data-photo]')
 if(!tile)return
 if(clear)grid.replaceChildren()
 if(clear&&!photos.length)grid.textContent=doc.documentElement.lang==='en'?'No approved photos yet.':'Chưa có ảnh được duyệt.'
 for(const pic of photos.reverse()){
  const item=tile.cloneNode(true),img=item.querySelector('img')
  img.removeAttribute('srcset');img.src=photo10(pic.id);img.style.filter=filter10(pic.filters)
  img.alt=doc.documentElement.lang==='en'?'Shared photo':'Ảnh đóng góp'
  item.hidden=false;item.dataset.record=pic.id
  if(!pic.public)item.dataset.private='1'
  grid.prepend(item)
 }
}
function display10(value){
 try{return JSON.parse(value).join(' · ')}catch{return value}
}
// Use native links so the full editors are loaded only on demand.
function manage10(doc,k,s){
 const intro=doc.querySelector('main .intro')
 if(!intro)return
 const can=key=>s.permissions.includes('*')||s.permissions.includes(key)
 const nav=doc.createElement('div')
 nav.setAttribute('role','group')
 nav.className='manage-actions'
 nav.setAttribute('aria-label','Công cụ quản lý')
 function link(title,path){
  const a=doc.createElement('a')
  a.className='textlink'
  a.href=path
  a.textContent=title
  nav.append(a)
 }
 if(k==='staff')link('Đăng nhập bằng Passkey','/admin/manage/')
 if(k==='media')link('Quản lý album và Photobooth','/media/manage/')
 if(s.staff){
  if((k==='admin'||k==='posts')&&can('posts.draft'))link('Viết chuyện','/admin/manage/?tab=posts&new=story')
  if(k==='admin')link('Quản trị đầy đủ','/admin/manage/')
  if((k==='admin'||k==='staffmail')&&can('registrations.read'))link('Đề xuất hợp tác','/admin/manage/?tab=proposals')
  if(k==='admin'&&can('settings.manage'))link('Chỉnh ảnh website','/admin/manage/?tab=settings&subtab=visuals')
  if(k==='admin'&&s.event&&can('events.write'))
   link('Sửa hoạt động','/admin/manage/?tab=events&edit='+encodeURIComponent(s.event.id))
  for(const [page,perm,tab,title] of [
   ['events','events.read','events','Quản lý hoạt động'],
   ['posts','posts.read','posts','Quản lý bài viết'],
   ['posts','reflections.read','reflections','Duyệt lưu bút'],
   ['members','members.read','members','Danh sách thành viên'],
   ['rsvps','registrations.read','registrations'+(s.event?'&eventId='+encodeURIComponent(s.event.id):''),'Quản lý và xuất danh sách']
  ])if(k===page&&(can(perm)||(page==='members'&&can('members.album_grant'))))link(title,'/admin/manage/?tab='+tab)
  if(k==='admin'&&can('media.read'))link('Quản lý album và Photobooth','/media/manage/')
  if(k==='vault'&&can('media.read')){
   const album=window.context&&selectAlbum10(s.albums,window.context)
   link('Quản lý album và Photobooth','/media/manage/'+(album?'?album='+encodeURIComponent(album.id):''))
  }
 }
 if(nav.childElementCount)intro.append(nav)
}

async function hydrate10(doc,k){
 const q=sel=>doc.querySelector(sel),en=doc.documentElement.lang==='en',t=(a,b)=>en?b:a
 if(k==='article'){
  const slug=location.pathname.split('/').filter(Boolean).pop()
  const albums=window.rise.reflectionAlbums
  if(albums&&Object.hasOwn(albums,slug)){
   const target=new URL(window.riseLink(en?'en-reflection':'reflection'),location.origin)
   target.searchParams.set('album',albums[slug])
   const link=doc.createElement('a')
   link.className='go'
   link.href=target.pathname+target.search
   link.textContent=t('Gửi cảm nhận','Share a reflection')
   q('main .reading').append(link)
  }
  return
 }
 if(k==='keepsake'){
  if(window.photo4&&window.event4&&!['mother','father','music','hill'].includes(window.event4)){
   const session=await read10('session'),album=selectAlbum10(session.albums,window.event4)
   if(!album)return go(en?'en-journey':'journey')
   q('.post4 > img').src=window.photo4
   q('.post4 strong').textContent=albumTitle10(album,session.events)
   q('.post4 small').textContent=album.event_date||''
   q('.after4 .textlink').dataset.go=en?'en-journey':'journey'
  }
  keepsake10(doc,en)
 }
 const feed=['album','fatherset','hillset','concert','journey']
 if(!restricted10(k)&&!feed.includes(k)&&!['upload','remove','media','inbox','reflection','reserve'].includes(k))return
 const s=live.session=k==='journey'?await journeySession10():await read10(['upload','media','vault'].includes(k)?'session&albums=1':'session')
 const me=live.member=s.member
 const local=key=>en?'en-'+key:key
 const redirect=key=>{q('main').replaceChildren();go(key)}
 const signIn=()=>redirect(en?'en-join':'login')
 const published=s.events||[]
 const granted=(cap,key)=>s.shifts?.some(x=>x.capability===cap&&x.scope_id===key)
 if(account10.includes(k)&&!me)return signIn()
 if(['member','card'].includes(k)&&s.application!=='accepted')return redirect(local('account'))
 if((ops10.includes(k)||k==='invite')&&!s.staff)return redirect('staff')
 if(k==='checkin'&&!s.staff&&!me)return signIn()
 const receptionIds=s.receptionIds||[]
 if(['admin','checkin','rsvps'].includes(k)){
  const requested=new URLSearchParams(location.search).get('eventId')
  const selected=k==='admin'&&requested?requested:receptionIds.find(id=>(!requested||requested===id)&&(s.staff||granted('event.checkin',id)))
  s.event=published.find(ev=>ev.id===selected)
  window.eventId=s.event?.id||''
  if(k!=='admin'&&!s.event){
   q('main').replaceChildren()
   const message=doc.createElement('p')
   message.textContent=t('Chưa có sự kiện để đón khách.','There is no event available for check-in.')
   q('main').append(message)
   if(s.staff)button10(q('main'),t('Xem sự kiện','View events'),()=>location.assign('/admin/manage/?tab=events'))
   return
  }
 }
 live.event=s.event?.id
 if(!window.eventId&&live.event&&restricted10(k))window.eventId=live.event
 manage10(doc,k,s)
 // Contributors can open their allowed tools without requesting owner-only queues.
 if((k==='members'&&!s.permissions.includes('*'))||
    (k==='posts'&&!s.permissions.some(p=>p==='*'||p==='reflections.read'))){
  q('main .personal')?.remove()
  return
 }
 if(k==='invite')return publish10(doc)
 if(k==='editor')return editor10(doc)
 if(k==='pending'&&s.application!=='apply')return redirect(local('account'))
 if(k==='apply'&&s.application==='accepted')return redirect(local('card'))
 if(k==='apply'&&s.application==='apply')return redirect(local('pending'))
 if(k==='reserve'){
  if(me){
   const fields=doc.querySelectorAll('main form input')
   if(!fields[0].value)fields[0].value=me.name
   if(!fields[1].value)fields[1].value=me.phone||''
  }
  return
 }
 if(k==='upload'&&me)q('.authfold')?.remove()
 if(q('[data-event-select]'))bindAlbum10(doc,k,s)
 if(feed.includes(k)){
  if(k==='journey'){
   const template=q('#jr-storage')?.content.querySelector('details.moment')
   const known=new Set()
   for(const row of doc.querySelectorAll('.journey-track > .jr-print')){
    const album=s.albums.find(a=>a.id===row.dataset.album)
    if(album&&(album.visibility!=='public'||album.event_id!==row.dataset.gathering)){
     // The session may reflect a change of access since the HTML response.
     delete row.dataset.album
     if(!Object.hasOwn(window.rise.archives,row.dataset.gathering)){
      const link=row.querySelector('.ev-entry')
      link.querySelector('.stack')?.remove()
      link.classList.add('moment')
      link.dataset.event=row.dataset.gathering
      row.replaceWith(link)
      continue
     }
    }
    known.add(row.dataset.event)
    if(row.dataset.album)known.add(row.dataset.album)
   }
   const additional=s.albums.filter(a=>a.hasPhotos&&!known.has(a.id)&&!known.has(albumKey10(a)))
   if(template&&additional.length){
    const group=doc.createElement('div'),heading=doc.createElement('h2')
    heading.textContent=t('Ảnh cộng đồng','Community photos')
    group.className='jr-column'
    const grid=doc.createElement('div')
    grid.className='archive jr-more'
    group.append(heading,grid)
    for(const album of additional){
     const row=template.cloneNode(true)
     row.dataset.event=album.id
     row.querySelector('.photos').setAttribute('aria-live','polite')
     row.removeAttribute('open')
     row.querySelector('.moment-copy strong').textContent=albumTitle10(album,s.events)
     row.querySelector('.moment-copy small').textContent=album.event_date||''
     row.querySelector('.moment-copy span').textContent=''
     row.querySelector('.stack').replaceChildren()
     row.querySelector('.photos').replaceChildren()
     row.querySelectorAll('.act a').forEach(a=>{if(!a.dataset.go?.endsWith('upload'))a.remove()})
     row.addEventListener('toggle',async()=>{
      if(!row.open||row.dataset.loaded)return
      row.dataset.loaded='1'
      const grid=row.querySelector('.photos')
      const placeholder=template.querySelector('.photos button').cloneNode(true)
      placeholder.hidden=true;grid.replaceChildren(placeholder)
      try{await gallery10(doc,k,album.id,row,true)}
      catch{delete row.dataset.loaded;grid.textContent=t('Mở lại bộ ảnh để thử lại.','Reopen the album to retry.')}
     })
     grid.append(row)
    }
    q('main .jr-meetings').append(group)
   }
  }
  await Promise.all(Array.from(doc.querySelectorAll(k==='journey'?'main details[data-event]':'main [data-event]'),async section=>{
   if(!section.querySelector('.photos button'))return
   const album=selectAlbum10(s.albums,section.dataset.event)
   if(!album)return
   // The journey usually links straight to a diary. Load an old inline gallery only when opened.
   if(k==='journey'&&!section.open){
    const load=async()=>{
     if(!section.open)return
     section.removeEventListener('toggle',load)
     try{await gallery10(doc,k,album.id,section)}
     catch{section.addEventListener('toggle',load)}
    }
    section.addEventListener('toggle',load)
   }else await gallery10(doc,k,album.id,section)
  }))
  return
 }
 if(media10.includes(k)){
  if(!s.staff){
   if(k==='moderate')return redirect('edit')
   doc.querySelectorAll('main [data-go=moderate],main .tools [data-go]:not([data-go=vault])').forEach(el=>el.remove())
  }
  const permitted=s.albums.filter(a=>a.edit)
  const album=window.context?selectAlbum10(permitted,window.context):permitted[0]
  if(!album)return redirect('media')
  window.context=album.id
  if(k==='vault'){
   const all=[...doc.querySelectorAll('main [data-event]')]
   const existing=all.find(el=>el.dataset.event===albumKey10(album))
   const target=existing||all[0]
   for(const el of all)if(el!==target)el.remove()
   if(!target)return
   if(!existing){
    target.querySelector('.stack')?.replaceChildren()
    target.querySelector('.moment-copy small').textContent=album.event_date||''
    target.querySelector('.moment-copy strong').textContent=album.title
    target.querySelector('.moment-copy span').textContent=''
    target.querySelector('.act a.go')?.remove()
   }
   const panel=target.closest('[data-set]')
   if(panel)panel.hidden=false
   target.dataset.event=albumKey10(album)
   return gallery10(doc,k,album.id,target,!existing)
  }
  return gallery10(doc,k,album.id)
 }
 if(k==='shift'){
  if(!s.staff&&!me)return signIn()
  if(!s.staff&&!granted('event.checkin',live.event)&&!granted('event.companion',live.event)){
   const assigned=s.shifts.find(x=>['event.checkin','event.companion'].includes(x.capability))
   if(!assigned)return redirect(local('account'))
   if(!published.some(x=>x.id===assigned.scope_id))throw new Error(t('Ca trực đã kết thúc.','The shift has ended.'))
   window.programme.select(assigned.scope_id);return go(local(k))
  }
 }
 if(k==='shift'&&!s.staff&&!granted('event.checkin',live.event))q('main [data-go=checkin]')?.remove()
 if(k==='admin'||k==='shift'){
  const event=s.event
  q('main .band h2').textContent=event?eventTitle10(event):t('Chưa có lịch mới','No upcoming events')
  q('main .band p').textContent=event?[event.date,event.time,event.location].join(' · '):''
  if(!receptionIds.includes(event?.id)){
   doc.querySelectorAll('main [data-go=checkin]').forEach(link=>link.remove())
   const guests=q('main [data-go=rsvps]')
   if(guests&&event&&s.permissions.some(p=>p==='*'||p==='registrations.read')){
    guests.removeAttribute('data-go')
    guests.href='/admin/manage/?tab=registrations&scope=history&eventId='+encodeURIComponent(event.id)
    guests.textContent=t('Danh sách khách','Guest list')
   }else guests?.remove()
  }
 }
 if(['permissions','tasks','checkin','rsvps','resources','metrics'].includes(k)){
  const intro=q('main .intro'),info=intro.querySelector('p')||intro.appendChild(doc.createElement('p'))
  info.textContent=s.event?[s.event.title,s.event.date,s.event.time].join(' · '):t('Chưa có lịch mới','No upcoming events')
  if(!s.event&&k!=='permissions'){
   q('main .worklist')?.remove();q('main form')?.remove();q('main .band')?.remove()
   return
  }
 }
 if(k==='permissions'){
  const role=q('main form select')
  const target=field10(role.form,'Bộ ảnh',s.albums.map(a=>[a.id,a.title]),window.context)
  const refresh=()=>{target.parentElement.hidden=target.disabled=role.selectedIndex!==1}
  role.addEventListener('change',refresh);refresh()
 }
 if(k==='checkin')return live.work(doc,k)
 if(k==='tasks'){
  const {items}=await read10('tasks')
  session9.work=Object.fromEntries(items.reverse().map(x=>JSON.parse(x.value)))
  return live.work(doc,k)
 }
 if(k==='inbox'){
  const event=s.event,select=q('main form select')
  q('main .intro small').textContent=window.eventData?.pillar||'HolaRise'
  q('main .intro p').textContent=event?[eventTitle10(event),event.location].join(' · '):t('Gửi lời nhắn tới ban điều phối.','Message the organising team.')
  select.options[0].textContent=t('Người đón','Event host')
  const update=()=>{q('main .intro p').textContent=select.selectedIndex===1?t('Gửi lời nhắn tới ban điều phối.','Message the organising team.'):[eventTitle10(event),event?.location].filter(Boolean).join(' · ')}
  select.addEventListener('change',update);update()
  if(!event){select.options[0].disabled=true;select.selectedIndex=1;select.dispatchEvent(new Event('change'))}
 }
 if(k==='history'){
  q('main [data-go$=after]')?.remove()
  for(const el of doc.querySelectorAll('main .moment')){
   const album=selectAlbum10(s.albums,el.dataset.event)
   if(!album||!s.bookings.some(x=>x.event_id===album.event_id&&x.status==='attended'))el.remove()
   else await gallery10(doc,k,album.id,el)
  }
  if(!s.bookings.length){
   const empty=doc.createElement('p')
   empty.textContent=t('Tài khoản này chưa có buổi gặp nào được ghi nhận.','No gatherings have been recorded for this account yet.')
   q('main .intro').append(empty)
  }
 }
 if(k==='account'||k==='member'){
  q('main aside small')?.remove()
  q('main aside a')?.remove()
 }
 if(me){
  const name=me.name
  const pending=s.application==='apply',accepted=s.application==='accepted'
  if(k==='shift'&&s.shifts.some(x=>x.capability==='event.companion')){
   const {threads}=await live.request('chat/threads?scope=companion')
    for(const item of threads.filter(row=>row.eventId===live.event)){
    const sender=item.guestName||item.memberName
    const label=t('Tin nhắn · ','Message · ')+(sender==='Khách tham dự'?t('Khách tham dự','Guest'):sender)
    button10(q('main .intro')||q('main .band div'),label,async()=>{
    const thread=await live.request('chat/messages?threadId='+encodeURIComponent(item.id))
    dialog10(doc,eventTitle10(published.find(ev=>ev.id===item.eventId)||s.event,item.eventTitle),thread.messages.map(m=>m.body).join(' · '),[[t('Trả lời','Reply'),async()=>{
     const field=q('dialog textarea')
     if(!field.value.trim())throw new Error(t('Nhập tin nhắn','Enter a message'))
     await live.request('chat/messages',{threadId:item.id,body:field.value.trim()});go(doc.body.dataset.id)
    }]])
    const field=doc.createElement('textarea');field.dataset.decision='';field.setAttribute('aria-label',t('Tin trả lời','Reply'))
    q('dialog p').after(field)
    })
   }
  }
  if(k==='account'||k==='member'){
   if(!s.shifts.some(x=>x.capability.startsWith('event.')))q('main [data-go$=shift]')?.remove()
   for(const x of s.shifts.filter(x=>x.capability==='event.checkin'||(x.capability==='event.companion'&&!granted('event.checkin',x.scope_id))))button10(q('main aside'),t('Ca trực · ','Shift · ')+eventTitle10(published.find(ev=>ev.id===x.scope_id),x.scope_id),()=>{window.programme.select(x.scope_id);go(local('shift'))})
   for(const cap of s.shifts.filter(x=>x.capability==='media.portal')){
    const album=selectAlbum10(s.albums,cap.scope_id)
    if(album)button10(q('main aside'),t('Kho ảnh · ','Media portal (Vietnamese) · ')+albumTitle10(album,published),()=>{window.context=cap.scope_id;go('vault')})
   }
   q('.band h2').textContent=t('Chào ','Hello, ')+name
   q('.band p').textContent=accepted?t('Thành viên','Member'):t('Tài khoản cá nhân','Personal account')
   const apply=q('main [data-go$=apply],main [data-go$=pending]')
   if(apply&&(pending||accepted)){
    apply.dataset.go=(en?'en-':'')+(accepted?'card':'pending')
    apply.querySelector('strong').textContent=accepted?t('Thẻ thành viên','Membership card'):t('Đang chờ phản hồi','Application pending')
   }
   for(const invite of s.invites)button10(q('.band div'),t('Nhận lời mời','View invitation'),()=>dialog10(doc,t('Lời mời','Invitation'),(invite.capability==='event.checkin'?t('Điểm danh','Check-in'):t('Phụ trách ảnh','Photo editor'))+' · '+(invite.capability==='event.checkin'?eventTitle10(published.find(ev=>ev.id===invite.scope_id),invite.scope_id):albumTitle10(selectAlbum10(s.albums,invite.scope_id)||{title:invite.scope_id},published)),[[t('Đồng ý','Accept'),async()=>{await write10('accept',invite.id);go(doc.body.dataset.id)}]]))
   button10(q('main aside'),t('Đăng xuất','Sign out'),async()=>{await live.request('member/auth/logout',{});live.member=null;clearProfile10();go(en?'en-join':'login')})
  }
  if(k==='profile'){
   const inputs=doc.querySelectorAll('main input')
   inputs[0].value=name;inputs[1].value=me.phone||''
   inputs[1].required=!me.email
   inputs[1].closest('label').firstChild.textContent=t('Số điện thoại','Phone')
   if(me.email)q('main .intro p').textContent=me.email
   const link=q('main [data-go$=reset]')
   if(link){
    link.textContent=t('Đổi mật khẩu','Change password')
    link.removeAttribute('data-go')
    link.href='#'
    link.addEventListener('click',e=>{
     e.preventDefault()
     dialog10(doc,t('Đổi mật khẩu','Change password'),me.email||me.phone,[[t('Lưu thay đổi','Save changes'),async()=>{
      const [current,next]=doc.querySelectorAll('dialog input[data-decision]')
      if(!current.value||next.value.length<6)throw new Error(t('Kiểm tra mật khẩu','Check passwords'))
      await live.request('member/profile',{currentPassword:current.value,newPassword:next.value},'PATCH')
      link.textContent=t('Đã đổi mật khẩu','Password updated')
     }]])
     for(const title of [t('Mật khẩu hiện tại','Current password'),t('Mật khẩu mới','New password')]){
      const input=doc.createElement('input');input.type='password';input.placeholder=title
      input.dataset.decision='';input.setAttribute('aria-label',title)
      q('dialog button[data-decision]').before(input)
     }
    })
   }
  }
  if(k==='card'&&accepted){
   q('.poster div').textContent=name
   q('.intro p').textContent=t('Mã thành viên · ','Member code · ')+me.code
   q('.poster div').style.overflowWrap='anywhere'
   if(q('.poster svg'))q('.poster svg').style.opacity='.24'
  }
  if(k==='reflection'&&s.notes.length)button10(q('main .intro'),t('Đọc lại nhật ký','Read journal'),()=>dialog10(doc,t('Chỉ mình tôi','Private'),s.notes.map(x=>JSON.parse(x.value)[1]).join(' · ')))
  if(k==='inbox')for(const item of s.messages){
   button10(q('main .intro'),item.value,async()=>{
    const thread=await live.request('chat/messages?threadId='+encodeURIComponent(item.id))
    dialog10(doc,t('Tin nhắn','Messages'),thread.messages.map(m=>m.body).join(' · '))
   })
  }
  if(k==='history'||k==='account'||k==='member'){
   for(const r of s.bookings)button10(q(k!=='history'?'main aside':'main .intro'),eventTitle10(published.find(ev=>ev.id===r.event_id),r.activity_title)+' · '+(r.status==='attended'?t('Đã có mặt','Attended'):t('Đã giữ chỗ','Reserved')),()=>{if(!window.programme.select(r.event_id))return go(local('journey'));session9.booked=true;go(local('ticket'))})
  }
 }
 if(!me&&k==='inbox'&&s.event){
  const {thread}=await live.request('chat/threads?scope=event&eventId='+encodeURIComponent(s.event.id))
  if(thread)button10(q('main .intro'),t('Đọc lại tin nhắn','View messages'),async()=>{
   const res=await live.request('chat/messages?threadId='+encodeURIComponent(thread.id))
   dialog10(doc,t('Tin nhắn','Messages'),res.messages.map(m=>m.body).join(' · '))
  })
 }
 if(!s.staff)return
 if(k==='admin')button10(q('main .intro'),'Đăng xuất',async()=>{await live.request('auth/logout',{});clearProfile10();go('staff')})
 if(k==='metrics'){
  email10(doc,s.event)
  const {counts}=await read10(k)
  q('.band h2').textContent=(counts.attended||0)+' người đã có mặt'
  q('.band p').textContent=counts.total+' lượt giữ chỗ'
 }
 if(k==='settings'){
  const routes=['contact','permissions','events']
  doc.querySelectorAll('.worklist button').forEach((el,i)=>el.onclick=()=>go(routes[i]))
 }
 if(!['events','log','posts','staffmail','members','resources','permissions','rsvps'].includes(k))return
 const items=k==='rsvps'?(await live.request('member/checkin?eventId='+encodeURIComponent(s.event.id))).attendees:(await read10(k)).items
 if(k==='resources'&&!items.length)q('main form').querySelectorAll('input')[1].value=s.event.title
 if(k==='resources'&&items.length){
  const values=JSON.parse(items[0].value)
  doc.querySelectorAll('main form input,main form textarea').forEach((el,i)=>{if(!el.value)el.value=values[i]||''})
 }
 if(k==='events'){
  const list=q('main .rows'),template=list.querySelector('a')
  list.replaceChildren()
  q('main [data-go=editor]').addEventListener('click',()=>{delete session9.editId;delete session9.draft},true)
  for(const [draft,rows] of [[true,items],[false,published.slice().reverse()]]){
   for(const row of rows){
    const a=template.cloneNode(true)
    a.removeAttribute('data-go');a.removeAttribute('href');a.querySelector('img')?.remove()
    a.querySelector('small').textContent=(draft?'Bản nháp · ':'')+row.date
    a.querySelector('strong').textContent=row.title
    a.tabIndex=0;a.setAttribute('role','button')
    if(!draft)a.onkeydown=e=>{if(e.key==='Enter')a.click()}
    if(draft){
     a.removeAttribute('role')
     a.href='/admin/manage/?tab=events&edit='+encodeURIComponent(row.id)
    }else a.onclick=()=>{window.programme.select(row.id);window.eventId=row.id;go('admin')}
    list.append(a)
   }
  }
 }
 if(k==='permissions')for(const item of items)button10(q('.qa'),item.name+' · '+(item.capability==='event.checkin'?'Điểm danh':'Ảnh'),()=>dialog10(doc,'Quyền truy cập',item.name,[['Thu hồi',async()=>{await write10('revoke',item.id);go(k)}]]))
 if(k==='log'){
  const list=q('main .qa'),tpl=list.querySelector('details')
  list.replaceChildren(...items.map(x=>{const el=tpl.cloneNode(true);el.querySelector('summary').textContent=label10[x.kind];el.querySelector('p').textContent='Lần ghi nhận '+x.id;return el}))
 }
 if(!['rsvps','members','staffmail','posts'].includes(k))return
 const list=q('.worklist'),tpl=list.firstElementChild
 list.replaceChildren(...items.map(x=>{
  const el=tpl.cloneNode(true),title=x.name||x.fullName||label10[x.kind]||'Cảm nhận ẩn danh'
  el.querySelector('strong').textContent=title
  el.querySelector('button').removeAttribute('data-task')
  el.querySelector('button').onclick=async()=>{
   const actions=[]
   if(k==='members')for(const [label,kind] of [['Đồng ý','accepted'],['Từ chối','declined']])actions.push([label,async()=>{await write10(kind,x.id);go(k)}])
   if(k==='rsvps')actions.push(['Điểm danh',()=>go('checkin')])
   if(k==='staffmail'&&x.kind!=='chat')actions.push(['Đã xử lý',async()=>{await write10('resolved',x.id,x.kind);go(k)}])
   if(x.kind==='chat')actions.push(['Trả lời',async()=>{
    const message=doc.querySelector('dialog textarea').value.trim()
    if(!message)throw new Error('Nhập tin nhắn')
    await live.request('chat/messages',{threadId:x.id,body:message});go(k)
   }])
   dialog10(doc,title,x.value?display10(x.value):[x.maskedPhone,x.checkedIn?'Đã có mặt':'Đã giữ chỗ'].join(' · '),actions)
   if(x.kind==='chat'){
    const field=doc.createElement('textarea');field.dataset.decision='';field.setAttribute('aria-label','Tin trả lời')
    q('dialog p').after(field)
   }
  }
  return el
 }))
 if(!items.length)list.textContent={
  rsvps:'Chưa có người giữ chỗ.',
  members:'Không có đơn thành viên chờ xét.',
  staffmail:'Không có yêu cầu nào cần xử lý.',
  posts:'Chưa có cảm nhận ẩn danh.'
 }[k]
}

// The approved poster itself is the download target. No social network requests.
function keepsake10(doc,en){
 const card=doc.querySelector('main .post4')
 if(!card)return
 card.tabIndex=0;card.setAttribute('role','button')
 card.title=en?'Save keepsake':'Lưu ảnh kỷ niệm'
 const caption=card.querySelector(':scope > div')
 if(caption){
  caption.id='keepsake-caption'
  card.id='keepsake-download'
  card.setAttribute('aria-labelledby',card.id+' '+caption.id)
 }
 card.setAttribute('aria-label',card.title)
 card.onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();card.click()}}
 card.onclick=async()=>{
  const img=card.querySelector(':scope>img'),logo=card.querySelector('.stamp7 img')
  await Promise.all([img.decode(),logo.decode()])
  const canvas=doc.createElement('canvas'),w=canvas.width=1080,h=canvas.height=card.classList.contains('wide')?1350:1920
  const ctx=canvas.getContext('2d')
  const scale=Math.max(w/img.naturalWidth,h/img.naturalHeight)
  const iw=img.naturalWidth*scale,ih=img.naturalHeight*scale
  ctx.drawImage(img,(w-iw)/2,(h-ih)/2,iw,ih)
  const gradient=ctx.createLinearGradient(0,h*.6,0,h)
  gradient.addColorStop(0,'transparent');gradient.addColorStop(1,'#032420f7')
  ctx.fillStyle=gradient;ctx.fillRect(0,0,w,h)
  ctx.filter='brightness(0) invert(1)';ctx.drawImage(logo,65,65,262,262*logo.naturalHeight/logo.naturalWidth);ctx.filter='none'
  ctx.font='700 64px "Be Vietnam Pro",sans-serif'
  const lines=['']
  for(const word of card.querySelector('strong').textContent.split(' ')){
   const s=(lines.at(-1)+' '+word).trim()
   if(ctx.measureText(s).width>w-130)lines.push(word)
   else lines[lines.length-1]=s
  }
  ctx.fillStyle='#fff'
  lines.forEach((line,i)=>ctx.fillText(line,65,h-85-(lines.length-1-i)*80))
  ctx.font='500 38px "Be Vietnam Pro",sans-serif';ctx.fillStyle='#bfe9d7'
  ctx.fillText(card.querySelector('small').textContent,65,h-105-lines.length*80)
  canvas.toBlob(blob=>{
   if(!blob)return
   const a=doc.createElement('a');a.download='HolaRise-'+w+'x'+h+'.jpg';a.href=URL.createObjectURL(blob)
   a.click();setTimeout(()=>URL.revokeObjectURL(a.href),30000)
  },'image/jpeg',.94)
 }
}

