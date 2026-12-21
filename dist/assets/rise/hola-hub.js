// Persist the dock position across visits. Chat history is scoped to one tab and language.
function dockHola(button,open){
 const key='holarise_fab_pos_v1'
 let drag,position,suppressClick=false
 try{position=JSON.parse(localStorage.getItem(key))}catch{}
 function bounds(){
  const gap=12,top=90
  return {gap,top,right:innerWidth-button.offsetWidth-gap,bottom:Math.max(top,innerHeight-button.offsetHeight-(innerWidth>760?82:36))}
 }
 function place(x,y){
  const {gap,top,right,bottom}=bounds()
  button.style.left=Math.max(gap,Math.min(right,x))+'px'
  button.style.top=Math.max(top,Math.min(bottom,y))+'px'
  button.style.bottom='auto'
 }
 function restore(){
  if(!position||!Number.isFinite(position.yRatio))return
  const {gap,top,right,bottom}=bounds()
  let y=top+position.yRatio*(bottom-top)
  // Keep a dragged shortcut on the same side without covering calendar filters.
  const filters=innerWidth<=760&&document.querySelector('main .filters')?.getBoundingClientRect()
  if(filters?.height&&y+button.offsetHeight>filters.top-8&&y<filters.bottom+8){
   y=filters.bottom+12<=bottom?filters.bottom+12:filters.top-button.offsetHeight-12
  }
  place(position.side==='right'?right:gap,y)
 }
 // Observe only the area under the dock. Keep its saved position while
 // a form or action scrolls past, without forcing layout on every scroll.
 let zone
 function protectActions(){
  zone?.disconnect()
  zone=null
  if(drag||innerWidth>760||!window.IntersectionObserver){
   button.style.visibility=''
   return
  }
  const rect=button.getBoundingClientRect()
  if(!rect.width)return // The menu or footer already hides the dock.
  const occupied=new Set()
  const margin=[-rect.top,rect.right-innerWidth,rect.bottom-innerHeight,-rect.left]
  zone=new IntersectionObserver((entries,observer)=>{
   if(observer!==zone||drag)return
   for(const entry of entries){
    if(entry.isIntersecting)occupied.add(entry.target)
    else occupied.delete(entry.target)
   }
   button.style.visibility=occupied.size?'hidden':''
  },{rootMargin:margin.map(n=>Math.ceil(n+3)+'px').join(' ')})
  // Observe stable containers so later guestbook responses are covered too.
  const targets='form,.go,.textlink,.rows a,summary,.act,#programs .list,h2,.meeting,.testimonial-card,.filters,.ev-status,.ev-list,.ev-wall,.ev-map,.ev-actions,.ev-heading,.ev-image,.ev-outline'
  document.querySelectorAll('main :is('+targets+')').forEach(el=>zone.observe(el))
 }
 function snap(side,yRatio){
  position={side,yRatio:Math.min(1,Math.max(0,yRatio))}
  try{localStorage.setItem(key,JSON.stringify(position))}catch{}
  button.classList.add('snap')
  restore()
  protectActions()
 }
 restore()
 protectActions()
 // The launcher regains its dimensions when the menu or footer clears.
 if(window.ResizeObserver)new ResizeObserver(()=>{if(!drag){restore();protectActions()}}).observe(button)
 button.addEventListener('transitionend',protectActions)
 window.addEventListener('resize',()=>{if(!drag){restore();protectActions()}})
 button.onpointerdown=e=>{
  if(!e.isPrimary||e.button!==0)return
  suppressClick=false
  const {left,top}=button.getBoundingClientRect()
  drag={id:e.pointerId,x:e.clientX,y:e.clientY,left,top}
  button.setPointerCapture(e.pointerId)
 }
 button.onpointermove=e=>{
  if(drag?.id!==e.pointerId)return
  const dx=e.clientX-drag.x,dy=e.clientY-drag.y
  if(!suppressClick&&Math.hypot(dx,dy)<7)return
  suppressClick=true
  button.classList.remove('snap')
  place(drag.left+dx,drag.top+dy)
 }
 button.onlostpointercapture=button.onpointerup=button.onpointercancel=e=>{
  if(drag?.id!==e.pointerId)return
  drag=null
  if(!suppressClick)return
  const {top,bottom}=bounds()
  snap(button.offsetLeft+button.offsetWidth/2>innerWidth/2?'right':'left',(button.offsetTop-top)/Math.max(1,bottom-top))
 }
 button.onkeydown=e=>{
  if(!['ArrowLeft','ArrowRight','ArrowUp','ArrowDown'].includes(e.key))return
  e.preventDefault()
  const {top,bottom}=bounds()
  const side=e.key==='ArrowRight'?'right':e.key==='ArrowLeft'?'left':position?.side||'left'
  snap(side,(button.offsetTop-top+(e.key==='ArrowUp'?-48:e.key==='ArrowDown'?48:0))/Math.max(1,bottom-top))
 }
 button.onclick=e=>{if(!suppressClick||!e.detail)open(e)}
}

async function holaScreenshot(){
 if(!window.modernScreenshot){
  await new Promise((resolve,reject)=>{
   const script=document.createElement('script')
   script.src='/assets/vendor/modern-screenshot.min.js'
   script.onload=resolve
   script.onerror=reject
   document.head.append(script)
  })
 }
 return window.modernScreenshot.domToCanvas(document.body,{
  width:innerWidth,height:innerHeight,scale:1,timeout:1500,font:false,backgroundColor:'#fff',
  style:{transform:'translate('+(-scrollX)+'px,'+(-scrollY)+'px)',transformOrigin:'top left',
   width:document.documentElement.scrollWidth+'px',height:document.documentElement.scrollHeight+'px'},
  filter:node=>{
   if(!node.matches)return true
   if(node.matches('dialog,script,noscript,iframe,video,.ask-launch,input,textarea,select,[contenteditable],[data-private],.ops'))return false
   if(node.matches('img')){
    const rect=node.getBoundingClientRect()
    if(rect.bottom<0||rect.top>innerHeight)return false
   }
   return true
  }
 })
}

async function holaAttachment(source){
 let image=source
 if(source instanceof File){
  if(!/^image\/(jpeg|png|webp)$/.test(source.type)||source.size>16*1024*1024)throw Error()
  image=new Image()
  const url=URL.createObjectURL(source)
  try{image.src=url;await image.decode()}finally{URL.revokeObjectURL(url)}
 }
 const canvas=document.createElement('canvas')
 for(let size=1280;size>=480;size-=200){
  const scale=Math.min(1,size/Math.max(image.width,image.height))
  canvas.width=Math.max(1,Math.round(image.width*scale))
  canvas.height=Math.max(1,Math.round(image.height*scale))
  const ctx=canvas.getContext('2d')
  ctx.fillStyle='#fff'
  ctx.fillRect(0,0,canvas.width,canvas.height)
  ctx.drawImage(image,0,0,canvas.width,canvas.height)
  const encoded=canvas.toDataURL('image/jpeg',.83)
  if(encoded.startsWith('data:image/jpeg;')&&encoded.length<690000)return encoded
 }
 throw Error()
}

window.mountHolaHub=function({add,t,en}){
 const lang=en?'en':'vi'
 const button=(parent,label,cls)=>{
  const el=add(parent,'button',label,cls)
  el.type='button'
  return el
 }
 const launcher=button(document.body,'','ask-launch')
 launcher.title=t('Hỏi Hola · Góp ý · Kéo để di chuyển','Ask Hola · Feedback · Drag to move')
 launcher.setAttribute('aria-label',launcher.title)
 launcher.innerHTML='<svg class="ask-heart" width="15" height="15" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M12 21.35l-1.45-1.32C5.4 15.36 2 12.28 2 8.5 2 5.42 4.42 3 7.5 3c1.74 0 3.41.81 4.5 2.09C13.09 3.81 14.76 3 16.5 3 19.58 3 22 5.42 22 8.5c0 3.78-3.4 6.86-8.55 11.54L12 21.35z"/></svg>'
 const panel=add(document.body,'dialog','','ask-panel')
 panel.setAttribute('aria-label',t('Hỏi Hola và góp ý','Ask Hola and send feedback'))
 const tabs=add(panel,'div','','ask-tabs')
 const ask=button(tabs,t('Hỏi Hola · AI','Ask Hola · AI'))
 const feedback=button(tabs,t('Góp ý','Feedback'))
 const close=button(tabs,'','dismiss')
 const icon=(target,path)=>{
  const svg=document.createElementNS('http://www.w3.org/2000/svg','svg')
  svg.setAttribute('viewBox','0 0 24 24')
  svg.setAttribute('aria-hidden','true')
  const line=document.createElementNS(svg.namespaceURI,'path')
  line.setAttribute('d',path)
  svg.append(line)
  target.prepend(svg)
 }
 icon(close,'M6 6l12 12M6 18 18 6')
 icon(ask,'M10 3Q10 13 1 13Q10 13 10 22Q10 13 19 13Q10 13 10 3ZM19 1v6m-3-3h6')
 close.setAttribute('aria-label',t('Đóng','Close'))
 close.onclick=()=>panel.close()
 panel.setAttribute('closedby','any')
 const chat=add(panel,'form','','ask-chat'),note=add(panel,'form','','ask-note')
 // The OS keyboard can shrink the visible area without changing the layout viewport.
 const viewport=window.visualViewport
 function fitPanel(){
  if(!viewport||!panel.open)return
  panel.style.setProperty('--visible-height',viewport.height+'px')
  panel.style.setProperty('--visible-top',viewport.offsetTop+'px')
 }
 panel.addEventListener('close',()=>{
  if(panel.open)return
  viewport?.removeEventListener('resize',fitPanel)
  viewport?.removeEventListener('scroll',fitPanel)
 })
 let unread=false
 function select(i){
  chat.hidden=!!i;note.hidden=!i
  ask.setAttribute('aria-pressed',String(!i))
  feedback.setAttribute('aria-pressed',String(!!i))
  if(!i&&panel.open&&unread)showLatest()
 }
 ask.onclick=()=>select(0)
 feedback.onclick=()=>select(1)
 select(0)
 // WebKit can give the first tab a keyboard focus ring even after a tap.
 function showPanel(event){
  panel.classList.toggle('pointer-open',!!event?.detail)
  panel.showModal()
  fitPanel()
  viewport?.addEventListener('resize',fitPanel)
  viewport?.addEventListener('scroll',fitPanel)
  if(!chat.hidden&&unread)showLatest()
  if(!event?.detail)(note.hidden?ask:feedback).focus({preventScroll:true})
 }
 // Sending temporarily disables the focused control, so Tab can start at body.
 document.addEventListener('keydown',e=>{
  if(panel.open && e.key==='Tab')panel.classList.remove('pointer-open')
 },true)
 panel.addEventListener('pointerdown',()=>panel.classList.add('pointer-open'))
 dockHola(launcher,showPanel)
 window.openHolaFeedback=event=>{select(1);showPanel(event)}
 if(document.body.dataset.page==='feedback'){
  const form=document.querySelector('main form')
  if(form){
   const entry=button(form.parentElement,t('Gửi góp ý hoặc báo lỗi','Send feedback or report a bug'),'go')
   entry.onclick=window.openHolaFeedback
   form.remove()
  }
 }
 function field(parent,placeholder,max,tag='textarea'){
  const el=add(parent,tag)
  el.placeholder=placeholder
  el.setAttribute('aria-label',placeholder)
  el.maxLength=max
  if(tag==='textarea'){el.rows=2;el.required=true}
  return el
 }
 function trap(form){
  const input=add(form,'input')
  input.hidden=true;input.name='website';input.autocomplete='off'
  return input
 }
 const chatTrap=trap(chat),noteTrap=trap(note)
 const prompt=add(chat,'div','','ask-row')
 const heading=add(prompt,'strong',t('Bạn muốn hỏi gì?','How can we help?'))
 const reset=button(prompt,t('Làm mới','New chat'),'ask-reset')
 icon(reset,'M3 4v6h6M3.5 10a8.5 8.5 0 1 1 .8 6')
 const timeline=add(chat,'div','','ask-scroll')
 heading.id='ask-heading'
 timeline.tabIndex=0
 timeline.setAttribute('role','region')
 timeline.setAttribute('aria-labelledby',heading.id)
 const thread=add(timeline,'div','','ask-thread')
 thread.setAttribute('role','log')
 const status=add(timeline,'output')
 const resources=add(timeline,'div','','ask-resources')
 const input=field(chat,t('Nhập câu hỏi cho Hola','Ask Hola a question'),500)
 input.minLength=2
 const send=add(chat,'button',t('Gửi câu hỏi','Send question'),'go')
 icon(send,'M4 12h16m-7-7 7 7-7 7')
 const help=add(chat,'a',t('Liên hệ ban điều phối qua Zalo','Contact the team on Zalo'),'ask-help')
 help.href='https://zalo.me/0777771948';help.target='_blank';help.rel='noopener noreferrer'
 const history=[]
 // Only the conversation scrolls. Keep the beginning of long replies in view.
 function showLatest(smooth=false){
  unread=!panel.open||chat.hidden
  if(unread)return
  const last=thread.lastElementChild
  const question=last?.classList.contains('ask-question')?last:last?.previousElementSibling
  const top=question?question.offsetTop-4+Math.max(0,question.offsetHeight+60-timeline.clientHeight):timeline.scrollHeight
  timeline.scrollTo({top,behavior:smooth&&matchMedia('(prefers-reduced-motion: no-preference)').matches?'smooth':'instant'})
 }
 function suggest(question,path){
  const next=button(resources,question)
  if(path)icon(next,path)
  next.onclick=()=>{if(!send.disabled){input.value=question;chat.requestSubmit()}}
 }
 function fresh(){
  history.length=0
  input.value=status.textContent=''
  thread.replaceChildren();resources.replaceChildren()
  heading.textContent=t('Bạn muốn hỏi gì?','How can we help?')
  suggest(t('Tuần này có hoạt động nào?','What’s on this week?'),'M5 5h14q2 0 2 2v12q0 2-2 2H5q-2 0-2-2V7q0-2 2-2ZM7 3v4m10-4v4M3 10h18M8 15h3')
  suggest(t('Mình đi một mình được không?','Can I come alone?'),'M15 20v-1a6 5 0 0 0-12 0v1M12.5 7.5a3.5 3.5 0 1 1-7 0 3.5 3.5 0 1 1 7 0ZM16 5a3 3 0 0 1 0 6m1 4q4 1 4 5')
  suggest(t('HolaRise có những chương trình nào?','What programmes does HolaRise run?'),'M5 17a1 1 0 1 1 0 2 1 1 0 1 1 0-2ZM5 18v-2Q2 3 21 3q0 16-14 15m-4 3 11-11')
  suggest(t('Làm sao để ghép xe?','How can I share a ride?'),'M3 16a4 4 0 1 0 8 0 4 4 0 0 0-8 0Zm12 0a4 4 0 1 0 8 0 4 4 0 0 0-8 0ZM7 16l4-8h5m3 8L15 4h-3')
  timeline.scrollTop=0
  unread=false
 }
 const sessionKey='holarise.chat.'+lang
 reset.onclick=()=>{
  try{sessionStorage.removeItem(sessionKey)}catch{}
  fresh()
 }
 fresh()
 try{
  const saved=JSON.parse(sessionStorage.getItem(sessionKey))
  if(Array.isArray(saved)&&saved.length&&saved.every(row=>['user','model'].includes(row?.role)&&typeof row.text==='string')){
   history.push(...saved.slice(-8))
   heading.textContent=t('Trò chuyện với Hola','Chat with Hola')
   resources.replaceChildren()
   for(const row of history)add(thread,'p',row.text,row.role==='user'?'ask-question':'')
   unread=true
  }
 }catch{}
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
  for(const q of data.followUps||[])suggest(q)
 }
 chat.onsubmit=async e=>{
  e.preventDefault()
  const draft=input.value,message=draft.trim()
  if(send.disabled)return
  if(message.length<2){
   status.textContent=t('Bạn nhập câu hỏi dài hơn một chút nhé.','Please enter a longer question.')
   timeline.scrollTop=status.offsetTop-4
   return
  }
  send.disabled=reset.disabled=true
  resources.hidden=true
  chat.classList.add('is-waiting')
  const question=add(thread,'p',message,'ask-question')
  input.value=''
  status.textContent=t('Hola đang trả lời…','Hola is replying…')
  showLatest(true)
  try{
   const data=await live.request('chat/assistant',{message,lang,website:chatTrap.value,pageUrl:location.pathname,history,stream:false})
   if(!data.reply)throw Error(t('Chưa có câu trả lời. Bạn thử lại nhé.','No reply yet. Please try again.'))
   history.push({role:'user',text:message},{role:'model',text:data.reply})
   if(history.length>8)history.splice(0,2)
   try{sessionStorage.setItem(sessionKey,JSON.stringify(history))}catch{}
   heading.textContent=t('Trò chuyện với Hola','Chat with Hola')
   const following=timeline.scrollTop+timeline.clientHeight>=timeline.scrollHeight-12
   status.textContent=''
   add(thread,'p',data.reply)
   showResources(data)
   resources.hidden=false
   if(following||!panel.open||chat.hidden)showLatest(true)
  }catch(err){
   question.remove()
   const error=en?'Could not get a reply. Please try again.':err.message
   status.textContent=input.value?message+'\n'+error:error
   if(!input.value)input.value=draft
   resources.hidden=false
   timeline.scrollTop=status.offsetTop-4
  }finally{
   chat.classList.remove('is-waiting')
   send.disabled=reset.disabled=false
  }
 }
 const fields=add(note,'div','','ask-scroll')
 const kinds=add(fields,'div','','ask-kinds')
 const hints=[t('Bạn muốn HolaRise cải thiện điều gì?','What could we improve?'),
  t('Bạn có ý tưởng gì cho HolaRise?','What would you like to suggest?'),
  t('Bạn gặp lỗi ở bước nào? Điều gì đã xảy ra?','Which step failed? What happened?')]
 const content=field(fields,hints[0],1500)
 content.rows=4;content.minLength=4
 const labels=[t('Góp ý','Feedback'),t('Đề xuất','Idea'),t('Báo lỗi','Bug report')]
 const options=labels.map(label=>button(kinds,label))
 let kind=0
 function choose(i){
  kind=i
  content.placeholder=hints[i]
  content.setAttribute('aria-label',hints[i])
  options.forEach((option,index)=>option.setAttribute('aria-pressed',String(i===index)))
 }
 options.forEach((option,i)=>option.onclick=()=>choose(i))
 choose(0)
 const tools=add(fields,'div','','ask-tools')
 const capture=button(tools,t('Chụp màn hình','Screenshot'))
 const upload=button(tools,t('Thêm ảnh','Add photo'))
 icon(capture,'M9 5l1.5-2h3L15 5h4a2 2 0 0 1 2 2v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2h4ZM16 12a4 4 0 1 1-8 0 4 4 0 1 1 8 0Z')
 icon(upload,'M14 4H5Q3 4 3 6v13q0 2 2 2h13q2 0 2-2v-9M3 17l5-5 4 4 2-2 6 6M19 2v6m-3-3h6')
 const file=add(tools,'input')
 file.type='file';file.hidden=true;file.accept='image/png,image/jpeg,image/webp'
 const preview=add(fields,'div','','ask-preview')
 const photo=add(preview,'img')
 photo.alt=t('Ảnh đính kèm','Attachment')
 const remove=button(preview,t('Xoá ảnh','Remove photo'))
 add(preview,'small',t('Kiểm tra thông tin riêng tư trong ảnh trước khi gửi.','Check the image for private details before sending.'))
 const contact=add(fields,'details')
 add(contact,'summary',t('Để lại liên hệ nếu muốn nhận phản hồi','Add contact details for a reply'))
 const author=field(contact,t('Tên của bạn','Your name'),100,'input')
 const address=field(contact,t('Email hoặc Zalo','Email or Zalo'),120,'input')
 add(contact,'small',t('Nếu đã đăng nhập, thông tin tài khoản sẽ đi kèm khi bạn để lại liên hệ.','If signed in, your account will be linked when you leave contact details.'))
 const submit=add(note,'button','','go')
 const result=add(fields,'output')
 result.setAttribute('aria-live','polite')
 const identified=()=>contact.open&&!!(author.value.trim()||address.value.trim())
 function label(){
  submit.textContent=identified()?t('Gửi góp ý','Send feedback'):t('Gửi ẩn danh','Send anonymously')
 }
 contact.ontoggle=author.oninput=address.oninput=label
 label()
 let attachment=''
 function attach(url){
  attachment=url;preview.hidden=!url;content.minLength=url?2:4
  if(url)photo.src=url
  else photo.removeAttribute('src')
  file.value=''
 }
 attach('')
 remove.onclick=()=>attach('')
 upload.onclick=()=>file.click()
 async function prepare(source){
  if(!source||submit.disabled)return
  capture.disabled=upload.disabled=remove.disabled=submit.disabled=true
  result.textContent=t('Đang chuẩn bị ảnh…','Preparing image…')
  let timer
  try{
   const image=source===capture?await Promise.race([holaScreenshot(),new Promise((_,reject)=>{
    timer=setTimeout(reject,10000)
   })]):source
   attach(await holaAttachment(image))
   result.textContent=''
  }catch{
   file.value=''
   result.textContent=t('Chưa thêm được ảnh. Hãy chọn ảnh JPEG, PNG hoặc WebP dưới 16 MB.','Could not attach the image. Choose JPEG, PNG or WebP under 16 MB.')
  }finally{
   clearTimeout(timer)
   capture.disabled=upload.disabled=remove.disabled=submit.disabled=false
   if(panel.open&&!note.hidden)fields.scrollTop=(result.textContent?result:preview).offsetTop-12
  }
 }
 note.onpaste=e=>{
  const image=Array.from(e.clipboardData?.files||[]).find(file=>file.type.startsWith('image/'))
  if(image){e.preventDefault();prepare(image)}
 }
 file.onchange=()=>prepare(file.files[0])
 capture.onclick=()=>prepare(capture)
 note.onsubmit=async e=>{
  e.preventDefault()
  if(submit.disabled)return
  const message=content.value.trim(),named=identified()
  if(message.length<content.minLength){
   result.textContent=t('Vui lòng viết rõ hơn một chút.','Please add a little more detail.')
   fields.scrollTop=fields.scrollHeight
   return
  }
  const data={lang,website:noteTrap.value,topicLabel:labels[kind],content:message,
   sourceKind:kind===2?'bug':'site',category:kind===1?'de-xuat':'cai-thien',
   pageUrl:location.pathname,isAnonymous:!named,authorName:named?author.value.trim():'',
   authorContact:named?address.value.trim():'',attachmentDataUrl:attachment,
   diagnostics:kind===2?innerWidth+' × '+innerHeight:''}
  for(const control of note.elements)control.disabled=true
  result.textContent=t('Đang gửi…','Sending…')
  try{
   const response=await live.request('event-feedback',data)
   const missing=attachment&&!response.attachmentSaved
   note.reset();contact.open=false;choose(0);attach('');label()
   result.textContent=missing?t('Đã nhận lời nhắn nhưng chưa lưu được ảnh.','Message received, but the image could not be saved.'):t('Cảm ơn bạn. HolaRise đã nhận được góp ý.','Thank you. HolaRise received your feedback.')
  }catch(err){result.textContent=en?'Could not send feedback. Please try again.':err.message}
  finally{
   for(const control of note.elements)control.disabled=false
   if(panel.open&&!note.hidden)fields.scrollTop=fields.scrollHeight
  }
 }
}
