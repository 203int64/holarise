window.live={
 async mount(win){
 const doc=win.document,k=doc.body.dataset.page
 const main=doc.querySelector('main')
 const privateView=restricted10(k)
 if(privateView)main.style.visibility='hidden'
 for(const f of doc.forms){
  if(!f.elements.website){
   const trap=doc.createElement('input')
   trap.hidden=true;trap.style.display="none";trap.name='website';trap.tabIndex=-1;trap.autocomplete='off'
   f.append(trap)
  }
 }
 try{
  await hydrate10(doc,k)
  if(privateView)main.style.visibility=''
 }catch(err){
  const msg=doc.createElement('p')
  msg.setAttribute('role','alert')
  msg.textContent=doc.documentElement.lang==='en'?'Unable to load this section. Please try again.':'Chưa tải được dữ liệu. '+err.message
  if(privateView){main.replaceChildren(msg);main.style.visibility=''}
  else main.append(msg)
 }
 },
 async request(path,data,method=data?'POST':'GET',signal){
 const upload=data instanceof FormData
 let res
 try{
  res=await fetch('/api/'+path,{method,signal,cache:'no-store',headers:upload?{}:{'Content-Type':'application/json'},body:upload?data:JSON.stringify(data)})
 }catch{
  throw new Error(document.documentElement.lang==='en'?'Connection interrupted. Check your connection.':'Kết nối bị gián đoạn. Vui lòng kiểm tra mạng.')
 }
 const result=await res.json().catch(()=>null)
 if(!res.ok||!result||result.ok===false){
  const error=new Error(Object.values(result?.error?.fields||{})[0]||result?.error?.message||result?.message||'Chưa kết nối được. Vui lòng thử lại.')
  error.code=result?.error?.code||result?.code;error.status=res.status
  throw error
 }
 return result
 },
 async work(doc,k){
 const list=doc.querySelector('.worklist')
 if(!list)return
 let rows
 if(k==='checkin'){
 rows=(await this.request('member/checkin?eventId='+encodeURIComponent(this.event))).attendees
 if(!rows.length){list.textContent='Chưa có người giữ chỗ.';return}
 rows.sort((a,b)=>a.fullName.localeCompare(b.fullName,'vi')||a.id.localeCompare(b.id))
 const template=list.firstElementChild
 list.replaceChildren(...rows.map(row=>{
 const item=template.cloneNode(true)
 item.querySelector('strong').textContent=row.fullName;item.dataset.registration=row.id
 return item
 }))
 }
 list.querySelectorAll('[data-task]').forEach((btn,i)=>{
 if(!rows&&btn.dataset.bound)return
 btn.dataset.bound='1'
 const key=k+i,row=rows?.[i]
 const paint=yes=>{
 btn.setAttribute('aria-pressed',String(yes))
 btn.textContent=yes?'Hoàn tác':rows?'Điểm danh':'Ghi nhận'
 let pill=btn.parentElement.querySelector('.pill')
 if(!pill){pill=doc.createElement('span');btn.before(pill)}
 pill.classList.add('pill')
 pill.classList.toggle('on',yes)
 pill.textContent=rows?(yes?'Đã có mặt':'Đã giữ chỗ'):(yes?'Hoàn tất':'Cần làm')
 }
 btn.paintState=paint
 paint(row?.checkedIn??!!session9.work[key])
 btn.addEventListener('click',async e=>{
 e.preventDefault();e.stopImmediatePropagation()
 const yes=btn.getAttribute('aria-pressed')!=='true'
 btn.disabled=true
 try{
 if(rows&&!row)return go('staff')
 if(row)await this.request('member/checkin',{eventId:this.event,registrationId:row.id,checkedIn:yes})
 else await write10('tasks',key,yes)
 session9.work[key]=yes
 paint(yes)
 }catch{btn.textContent='Kiểm tra quyền truy cập'}finally{btn.disabled=false}
 },true)
 })
 },
 async submit(win,f){
 if(this.busy||!f.isConnected||!f.reportValidity())return
 const doc=win.document,en=doc.documentElement.lang==='en',t=(vi,eng)=>en?eng:vi
 const fields=[...f.querySelectorAll('input:not([name=website]),select,textarea')],values=fields.map(el=>el.type==='password'?el.value:el.value.trim())
 const [a,b,c]=values,auth=f.closest('.authfold')
 const kind=f.closest('#proposal')?'proposal':auth?(fields.length===3?'register':'login'):doc.body.dataset.page
 if(kind==='reset')return recoverMember(f,this.request.bind(this),t,en)
 const model=session9,api=this.request.bind(this)
 const website=f.elements.website?.value||''
 const report=msg=>{
  const out=f.querySelector('output')||f.appendChild(doc.createElement('output'))
  out.hidden=false;out.className='done9';out.textContent=msg
  out.scrollIntoView({block:'nearest'})
 }
 let loggedIn=false
 let message=t('Đã lưu.','Saved.')
 this.busy=true
 try{
 if(kind==='reserve'||kind==='inbox'){
  const info=await read10('session')
  loggedIn=!!info.member
  const direct=kind==='inbox'&&fields[0].selectedIndex===1
  if(!direct&&(!info.event||!window.eventId||info.event.id!==window.eventId))throw new Error(t('Vui lòng chọn một buổi gặp.','Please select an event.'))
  if(kind==='inbox'&&!info.member&&!this.contact?.[1]){
   dialog10(doc,t('Để người đón trả lời','Contact details'),t('Bạn muốn được gọi là gì?','What should we call you?'),[[t('Gửi tin nhắn','Send message'),async()=>{
    const inputs=doc.querySelectorAll('dialog input[data-decision]')
    const contact=Array.from(inputs,el=>el.value.trim())
    if(contact[0].length<2||contact[1].length<6)throw new Error(t('Kiểm tra thông tin','Check details'))
    this.contact=contact
    setTimeout(()=>f.requestSubmit(),0)
   }]])
   const dlg=doc.querySelector('dialog')
   for(const label of [t('Tên bạn','Name'),t('Số điện thoại hoặc email','Phone or email')]){
    const input=doc.createElement('input');input.dataset.decision='';input.placeholder=label;input.setAttribute('aria-label',label)
    dlg.querySelector('button[data-decision]').before(input)
   }
   return
  }
  this.event=window.eventId
  this.title=info.event?.title
 }
 switch(kind){
 case 'moderate':case 'permissions':{
  const pic=doc.body.dataset.reviewId
  if(kind==='moderate'&&!pic)throw new Error('Chưa có ảnh chờ duyệt hoặc chưa được phân quyền.')
  const args=kind==='permissions'?[a,b,b==='Phụ trách ảnh'?fields.at(-1).value:window.eventId]:[pic,['internal','participants','public'][fields[1].selectedIndex]]
  dialog10(doc,kind==='permissions'?'Lời mời':'Duyệt ảnh',kind==='permissions'?a+' · '+b+' · '+(b==='Phụ trách ảnh'?fields.at(-1).selectedOptions[0]?.textContent:live.session.event?.title||''):b,[['Xác nhận',async()=>{
   await write10(kind,...args)
   if(kind==='moderate'){go('vault');return}
   report('Đã gửi lời mời qua tài khoản.')
  }]])
  return
 }
 case 'media':
 if(b||c)await api('auth/media-login',{identifier:b,password:c,pin:values[3]})
 await write10('media',a);window.context=a;break
 case 'reserve':
 await api('reserve',{source:'event_modal',fullName:a,phone:b,eventId:this.event,activity:this.title,lang:en?'en':'vi',website})
 model.booked=true;break
 case 'proposal':
 await api('registrations',{source:'join_page',fullName:a,organization:b,contact:c,role:'Đối tác',website,lang:en?'en':'vi'})
 message=t('HolaRise đã nhận đề xuất hợp tác.','Thank you for your proposal.');break
 case 'join':case 'login':case 'register':case 'profile':{
 const res=kind==='profile'?await api('member/profile',{name:a,phone:b},'PATCH'):
 kind==='register'?await api('member/auth/register',{name:a,identifier:b,password:c,website}):
 await api('member/auth/login',{identifier:a,password:b})
 this.member=res.member;model.account=true
 if(kind!=='profile'){
  try{await write10('claim')}catch{
   // Authentication already succeeded. Never prompt for a second registration.
   report(t('Đã đăng nhập. Vui lòng kiểm tra lượt giữ chỗ trong tài khoản.','Signed in. Check your reservation in your account.'))
   if(!auth)button10(f,t('Về tài khoản','My account'),()=>go(en?'en-account':'account'))
   return
  }
 }
 if(auth){
 if(doc.body.dataset.page==='upload')bindAlbum10(doc,'upload',await read10('session&albums=1'))
 message=t('Đã đăng nhập. Bạn có thể góp ảnh.','Signed in. You can add photos.');f.reset()}
 break}
 case 'upload':{
 if(!this.member){const fold=doc.querySelector('.authfold');fold.open=true;fold.querySelector('input').focus();return}
 const files=[...f.querySelector('input[type=file]').files]
 let count=0
 const sent=this.uploads??=new WeakMap()
 for(const file of files){
 if(sent.get(file)===a){count++;continue}
 const data=new FormData();data.append('file',file)
 await api('member/albums/'+encodeURIComponent(a)+'/photos',data);sent.set(file,a);count++
 }
 message=t(count+' ảnh đang chờ duyệt.',count+' pending review.');break}
 case 'inbox':
 if(fields[0].selectedIndex===1){
  if(loggedIn)await api('chat/threads',{kind:'member_direct',body:b})
  else await api('community',{kind:'contact',values:[a,this.contact[1],b],website})
 }else await api('chat/threads',{eventId:this.event,body:b,guestName:this.contact?.[0],guestContact:this.contact?.[1]})
 message=t('Đã gửi tin nhắn.','Message sent.');f.reset()
 break
 case 'staff':await api('auth/login',{email:a,password:b});break
 case 'editor':{
 const path='admin/events'+(model.editId?'/'+encodeURIComponent(model.editId):'')
 if(model.editId&&(await api(path)).item.status!=='draft')throw new Error('Hoạt động đã được đăng. Hãy mở lại danh sách.')
 if(b.split('T')[1]>=values[9])throw new Error('Giờ kết thúc cần sau giờ bắt đầu trong cùng ngày.')
 const saved=await api(path,{status:'draft',title:a,type:values[8],filters:[values[8].toLowerCase()],date:b.split('T')[0],time:b.split('T')[1]+' – '+values[9],location:c,fee:values[3]+' đồng',seatCapacity:Number(values[5]),summary:values[7],highlights:[values[4],values[6]],zaloGroupUrl:values[10]},model.editId?'PUT':'POST')
 model.editId=saved.item.id
 model.draft=values;break}
 case 'feedback':await api('registrations',{source:'feedback',note:en?a:b,role:en?'Feedback':a,website,lang:en?'en':'vi'});message=t('Đã nhận góp ý.','Feedback received.');break
 default:
 if(kind==='apply'&&en)values.splice(0,2,'Membership',a)
 await api('community',{kind:kind==='reflection'?(fields[2].selectedIndex?'anonymous':'private'):kind,values,website,eventId:window.eventId})
 if(kind==='reflection'){
  message=fields[2].selectedIndex?t('Đã gửi ẩn danh cho ban tổ chức.','Sent anonymously to the organisers.'):t('Đã lưu vào nhật ký riêng.','Saved to your private journal.')
  fields[1].value=''
 }
 if(kind==='apply')model.pending=true

 }
 if(!f.isConnected)return
 if(f.dataset.next)go(f.dataset.next)
 else report(message)
 }catch(err){
 if(['DUPLICATE_MEMBER','DUPLICATE_PHONE'].includes(err.code))return report(t('Vui lòng kiểm tra thông tin hoặc liên hệ ban điều phối.','Check your details or contact the organising team.'))
 if(kind==='reserve'&&err.status===409&&win.programme){
  await win.programme.load()
  const target=win.programme.resolve(doc.body.dataset.id)
  if(target!==doc.body.dataset.id)return go(target)
 }
 report(t('Chưa hoàn tất. '+err.message,'Unable to complete this action. Please check your details and access.'))}
 finally{this.busy=false}
 }
}

// Keep the challenge and the new password in this form only, never in history or storage.
async function recoverMember(form, request, t, en) {
 const email=form.querySelector('input[type=email]')
 const submit=form.querySelector('button.go')
 const code=form.querySelector('[autocomplete=one-time-code]')
 const password=form.querySelector('[autocomplete=new-password]')
 const output=form.querySelector('output')
 const status=text=>{output.hidden=false;output.className='done9';output.textContent=text}
 const intro=document.querySelector('main .intro p')
 const send=t('Gửi mã xác nhận','Send code')
 const inputError=t('Mã không đúng hoặc đã hết hạn. Hãy kiểm tra lại hoặc yêu cầu mã mới.','Invalid or expired code. Check it or request a new one.')
 const body={email:email.value.trim(),website:form.elements.website?.value||'',lang:en?'en':'vi'}
 if(code&&(!/^\d{6}$/.test(code.value)||password.value.trim().length<8)){
  status(t('Nhập đủ 6 chữ số và mật khẩu từ 8 ký tự.','Enter six digits and at least eight password characters.'))
  return
 }
 try{
  if(code){
   await request('member/auth/recovery',{...body,action:'confirm',code:code.value,password:password.value})
   form.reset()
   form.querySelectorAll('label,button').forEach(node=>node.remove())
   document.querySelector('main h1').textContent=t('Đã đổi mật khẩu','Password updated')
   intro.textContent=t('Bạn có thể đăng nhập bằng mật khẩu mới.','Sign in with your new password.')
   output.hidden=true
   form.querySelector('a').focus()
   return
  }
  await request('member/auth/recovery',{...body,action:'request'})
  email.readOnly=true
  intro.textContent=t('Nếu email khớp với tài khoản, bạn sẽ nhận được mã có hiệu lực trong 10 phút.','If the email matches an account, you will receive a code valid for 10 minutes.')
  const otp=field10(form,t('Mã xác nhận','Confirmation code'),'text')
  Object.assign(otp,{inputMode:'numeric',maxLength:6,pattern:'[0-9]{6}'})
  otp.autocomplete='one-time-code'
  const pw=field10(form,t('Mật khẩu mới từ 8 ký tự','New password, at least 8 characters'),'password')
  Object.assign(pw,{autocomplete:'new-password',minLength:8,maxLength:128})
  submit.dataset.label=t('Đổi mật khẩu','Reset password')
  const again=document.createElement('button')
  again.type='button';again.className='textlink'
  again.textContent=t('Đổi email hoặc gửi lại mã','Change email or resend')
  again.onclick=()=>{
   if(submit.disabled)return
   otp.closest('label').remove();pw.closest('label').remove();again.remove()
   email.readOnly=false;email.focus();output.hidden=true
   intro.textContent=t('Bạn có thể yêu cầu mã mới sau 60 giây.','You can request another code after 60 seconds.')
   submit.dataset.label=submit.textContent=send
  }
  submit.after(again)
  output.hidden=true
  otp.focus()
 }catch(err){
  status(err.code==='INVALID_CODE'?inputError:err.status===429?
   t('Bạn đã thử nhiều lần. Vui lòng thử lại sau 10 phút.','Too many attempts. Try again in 10 minutes.'):
   t('Chưa thể xử lý yêu cầu. Vui lòng thử lại sau.','Unable to process your request. Please try again later.'))
 }
}
