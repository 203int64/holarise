window.setupRiseNavigation=function(id){
const q=s=>document.querySelector(s),h=q('header'),hamb=q('#hamb'),nav=q('nav'),drop=q('nav details'),credit=q('.credit')||document.createElement('details'),dlg=q('dialog')
const reduced=matchMedia('(prefers-reduced-motion:reduce)')
const summary=drop.querySelector('summary')
let hoverTimer,autoOpened=false
function stopHover(){clearTimeout(hoverTimer)}
drop.addEventListener('pointerenter',e=>{
 if(e.pointerType!=='mouse'||innerWidth<=980)return
 stopHover()
 if(!drop.open){autoOpened=true;drop.open=true}
})
drop.addEventListener('pointerleave',e=>{
 if(e.pointerType!=='mouse'||innerWidth<=980)return
 stopHover()
 hoverTimer=setTimeout(()=>{if(!drop.matches(':hover')&&!drop.querySelector(':focus-visible'))drop.open=false},180)
})
summary.addEventListener('click',e=>{
 if(e.detail&&autoOpened&&drop.open&&innerWidth>980){e.preventDefault();autoOpened=false}
})
drop.addEventListener('toggle',()=>{if(!drop.open){autoOpened=false;stopHover()}})
drop.addEventListener('focusout',e=>{if(e.relatedTarget&&!drop.contains(e.relatedTarget))drop.open=false})
drop.addEventListener('keydown',e=>{
 if(e.key==='Escape'&&drop.open){e.stopPropagation();drop.open=false;summary.focus()}
 if(e.key==='ArrowDown'&&e.target===summary){e.preventDefault();drop.open=true;drop.querySelector('a').focus()}
})

const up=q('#up')
function syncReadingProgress(){
 const distance=document.documentElement.scrollHeight-innerHeight
 up.hidden=innerWidth<761||scrollY<=440||distance<=0
 if(up.hidden)return
 const progress=scrollY>=distance-1?100:100*scrollY/distance
 up.style.setProperty('--reading-progress',progress.toFixed(2)+'%')
}
addEventListener('resize',onScroll)
if('ResizeObserver' in window)new ResizeObserver(onScroll).observe(document.body)

// Keep the bar clear. Only the foreground changes at dark section boundaries.
const findPanels=()=>[...document.querySelectorAll('main .hero,main .dark,main .band.forest')]
let darkPanels=findPanels()
function onScroll(){
 const y=window.scrollY
 const mid=h.offsetHeight/2
 const dark=darkPanels.some(panel=>{
  const box=panel.getBoundingClientRect()
  return box.top<=mid && box.bottom>mid
 })
 h.classList.toggle('on-dark',dark)
 if(y>48)h.classList.add('sc')
 else if(y<16)h.classList.remove('sc')
 syncReadingProgress()
}
let scheduled=false
addEventListener('scroll',()=>{
 if(scheduled)return
 scheduled=true
 requestAnimationFrame(()=>{scheduled=false;onScroll()})
},{passive:true})
onScroll()

const mobile=matchMedia('(max-width:980px)')
nav.inert=mobile.matches
function menu(on){
 if(on){
  nav.dataset.reveal=''
  nav.scrollTop=0
 }else drop.open=false
 nav.inert=mobile.matches&&!on
 h.classList.toggle('open',on)
 hamb.setAttribute('aria-expanded',String(on))
 hamb.setAttribute('aria-label',document.documentElement.lang==='en'?(on?'Close menu':'Open menu'):(on?'Đóng menu':'Mở menu'))
 document.body.style.overflow=on?'hidden':''
 up.inert=q('main').inert=q('footer').inert=on
}
hamb.onclick=()=>{
 menu(!h.classList.contains('open'))
 if(h.classList.contains('open'))nav.querySelector('button').focus({preventScroll:true})
}
up.addEventListener('click',e=>{
 e.preventDefault()
 menu(false)
 window.scrollTo({top:0,behavior:reduced.matches?'instant':'smooth'})
})
mobile.addEventListener('change',()=>{
 delete nav.dataset.reveal
 menu(false)
})
document.addEventListener('click',e=>{let link=e.target.closest('a[href]');if(e.defaultPrevented)return;if(link&&link.hash&&link.getAttribute('href').startsWith('#')){e.preventDefault();menu(false);q(link.hash)?.scrollIntoView()}if(!drop.contains(e.target))drop.open=false;if(!credit.contains(e.target))credit.open=false;if(e.target.closest('nav a,nav button,.brand'))menu(false)})
document.addEventListener('keydown',e=>{if(e.key==='Tab'&&h.classList.contains('open')){if(e.target===hamb&&!e.shiftKey){e.preventDefault();q('.brand').focus()}else if(e.target===q('.brand')&&e.shiftKey){e.preventDefault();hamb.focus()}}if(e.key==='Escape'){if(drop.open)drop.open=false;else if(h.matches('.open')){menu(false);hamb.focus({preventScroll:true})}credit.open=false}})
const heroCreditArea=credit.closest('.hero')||credit
heroCreditArea.addEventListener('pointerenter',e=>{if(e.pointerType==='mouse')credit.open=true})
heroCreditArea.addEventListener('pointerleave',e=>{if(e.pointerType==='mouse')credit.open=false})
function show(title,copy,photo){q('dialog h3').textContent=title;q('dialog p').textContent=copy;let img=q('dialog img');img.hidden=!photo;img.style.display=photo?'block':'none';if(photo)img.src=photo;dlg.showModal()}
q('dialog button').onclick=()=>dlg.close()
dlg.onclick=e=>{if(e.target===dlg)dlg.close()}
const eng=document.documentElement.lang==='en'
let openPhoto
const paths={'gioi-thieu/':'about','gioi-thieu/#holaconnect':'connect','gioi-thieu/#holaheart':'heart','gioi-thieu/#holagreen':'green','lich-hoat-dong/':'schedule','hanh-trinh/':'journey','bio/':'bio','chinh-sach/':'policy','tham-gia/':'partner','tham-gia/?tab=member':'login','en/':eng?'home':'en-home'}
const go=key=>window.go(key)
document.addEventListener('click',e=>{
 let a=e.target.closest('[data-go],a,[data-info],[data-photo],[data-task]')
 if(!a)return
 let href=a.getAttribute('href')||'',key=a.dataset.go||paths[href.replace('https://holarise.org/','')]||({about:'about',agenda:'schedule',feedback:'feedback',install:'install',account:'login',english:'en-home'})[a.dataset.info]
 if(a.dataset.info==='feedback'&&window.openHolaFeedback){e.preventDefault();window.openHolaFeedback(e);return}
 if(a.dataset.locale){
   if(!e.metaKey&&!e.ctrlKey&&!e.shiftKey){e.preventDefault();go(a.dataset.locale)}
   return
 }
 if(id.endsWith('article')&&a.matches('.drawer-en,.lang-switch'))return
 if(a.closest('nav')&&href.startsWith('#')&&!a.dataset.go)key=href==='#story'?'journey':href.slice(1)
 if(href==='#story'&&!key)key='journey'
 if(a.classList.contains('brand'))key='home'
 const base=id.replace(/^en-/,'')
 const pair={login:'join',policy:'privacy'}
 if(a.matches('.lang-switch')||href==='https://holarise.org/en/'||a.dataset.info==='english'){
   key=eng?({join:'login',privacy:'policy'}[base]||base):'en-'+(pair[base]||base)
   if(!window.hasPage(key)){e.preventDefault();show('English','Chưa có bản tiếng Anh cho màn nội bộ này.');return}
 }else if(eng&&!a.dataset.go&&key)key='en-'+(pair[key]||key)


 if(key==='inbox'||key==='en-inbox'){window.messageTeam=base==='shift';window.session9.from=base;window.session9.absent=href==='#cancel'}
 if((key==='partner'||key==='en-partner')&&window.partnership){
   e.preventDefault();window.partnership.open(a);return
 }
 if(key){
   if(e.metaKey||e.ctrlKey||e.shiftKey)return
   if(key.endsWith('schedule'))window.filterKey=['connect','heart','green'].includes(base)&&!a.closest('header,footer')?base:'all'

   e.preventDefault()
   const event=a.closest('[data-event]')?.dataset.event||(['hill','father','music','mother'].includes(base)?base:null)
   if(event)window.context=event
   go(key);return
 }
 if(a.hasAttribute('data-photo'))openPhoto?.(a)
},true)

// The header and navigation are ready before any calendar or screen fetch.
// Attach controls to the final markup only after the route has resolved.
return function setupPage(selected){
 id=selected
 darkPanels=findPanels()
 onScroll()
// Keep the floating assistant clear of account and language controls on phones.
const footer=q('.site-footer')
if(footer && 'IntersectionObserver' in window){
 const observer=new IntersectionObserver(([entry])=>{
   document.body.classList.toggle('at-footer',entry.isIntersecting)
 })
 observer.observe(footer)
}
// Hide footer PWA install button when app is already installed.
const installBtn=document.querySelector('footer [data-info="install"]')
if(installBtn){
 const hideInstall=()=>{installBtn.hidden=true}
 const standalone=Boolean((window.matchMedia&&window.matchMedia('(display-mode: standalone)').matches)||window.navigator.standalone===true)
 let savedInstalled=false
 try{savedInstalled=localStorage.getItem('holarise_pwa_installed')==='1'}catch{}
 if(standalone||savedInstalled)hideInstall()
 else if(navigator.getInstalledRelatedApps){
  navigator.getInstalledRelatedApps().then(apps=>{if(Array.isArray(apps)&&apps.length)hideInstall()}).catch(()=>{})
 }
 window.addEventListener('appinstalled',()=>{try{localStorage.setItem('holarise_pwa_installed','1')}catch{};hideInstall()})
}

document.querySelectorAll('.wall button').forEach(b=>b.onclick=()=>{show(b.firstChild.alt,'',b.firstChild.src);open8(b,false)})
const all=(s,root=document)=>Array.from(root.querySelectorAll(s))
const sheet=q('#proposal'),invitation=q('#partner .propose')
if(sheet){
 let opener,closing=false,animation,downOnBackdrop=false
 const onOutside=e=>{const r=sheet.getBoundingClientRect();return e.target===sheet&&(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)}
 const narrow=matchMedia('(max-width:760px)')
 const frames=()=>narrow.matches
   ?[{transform:'translateY(100%)'},{transform:'translateY(0)'}]
   :[{transform:'translateY(26px) scale(.965)',opacity:0},{transform:'translateY(0) scale(1)',opacity:1}]
 function animate(opening){
   if(reduced.matches||!sheet.animate){if(!opening)sheet.close();return}
   if(animation?.playState==='running'){animation.reverse();return}
   const keys=frames()
   animation=sheet.animate(opening?keys:keys.reverse(),{duration:opening?440:260,easing:opening?'cubic-bezier(.16,.86,.23,1)':'cubic-bezier(.4,0,.7,.25)'})
   animation.onfinish=()=>{animation=null;if(closing&&sheet.open)sheet.close()}
 }
 function hide(){
   if(!sheet.open||closing)return
   closing=true;sheet.classList.add('closing');animate(false)
 }
 function openProposal(el){
   if(sheet.open&&!closing)return
   if(!sheet.open){
     const inMenu=h.matches('.open')&&h.contains(el)
     opener=inMenu?hamb:el
     menu(false)
     sheet.showModal()
     sheet.scrollTop=0
   }
   closing=false;sheet.classList.remove('closing')
   animate(true)
 }
 sheet.addEventListener('cancel',e=>{e.preventDefault();hide()})
 sheet.querySelector('.proposal-x').onclick=hide
 sheet.addEventListener('pointerdown',e=>{downOnBackdrop=onOutside(e)})
 sheet.addEventListener('click',e=>{if(downOnBackdrop&&onOutside(e))hide();downOnBackdrop=false})
 sheet.addEventListener('close',()=>{
   if(sheet.open)return
   animation?.cancel();animation=null;closing=false;sheet.classList.remove('closing')
   opener?.focus({preventScroll:true})
 })
 reduced.addEventListener('change',()=>{if(reduced.matches)animation?.finish()})
 invitation?.addEventListener('click',()=>openProposal(invitation))
 for(const el of document.querySelectorAll('nav a[href="#partner"],[data-go="partner"],[data-go="en-partner"]')){
   el.setAttribute('aria-haspopup','dialog');el.setAttribute('aria-controls','proposal')
 }
 window.partnership={open:openProposal,close:hide,active:()=>sheet.open&&!closing}
}
window.focusPartners=()=>{
 const section=q('.allies')
 if(section)window.scrollTo({top:scrollY+section.getBoundingClientRect().top-Math.max(68,(innerHeight-section.offsetHeight)*.51),behavior:'instant'})
}

const model9=window.session9, page9=id.replace(/^en-/,''), wording9=(vi,en)=>eng?en:vi
function link9(key,label){
 const a=document.createElement('a')
 a.dataset.go=(eng?'en-':'')+(eng&&key==='login'?'join':key)
 a.href='#'+a.dataset.go;a.textContent=label
 return a
}
function fields9(f){return all('input:not([name=website]),select,textarea',f)}
function setup9(){
 const t=wording9
 const picker=q('input[type=file]')
 if(picker)picker.addEventListener('change',()=>{
  q('[data-photo9]')?.remove()
  if(picker.files[0]?.type.startsWith('image/')){
   const img=new Image();img.dataset.photo9='';img.alt=t('Ảnh đã chọn','Selected photo')
   img.src=URL.createObjectURL(picker.files[0]);img.onload=img.onerror=()=>URL.revokeObjectURL(img.src)
   picker.closest('label').after(img)
  }
 })
 if(page9==='inbox'&&model9.absent)q('main h1').textContent=t('Báo vắng với người đón','Let your host know')
 if(page9==='invite'&&model9.draft&&!eng){
  const [title,date,where,price,who,capacity,language,travel]=model9.draft
  q('main h1').textContent=title
  const time=new Date(date).toLocaleString('vi-VN',{dateStyle:'short',timeStyle:'short'})
  all('.facts>*').forEach((el,i)=>el.textContent=[time,where,price+' đồng · '+language][i])
  q('.invitebody p').textContent=who+' đón bạn tại '+where+'. '+travel
  q('.invitebody p+p').textContent='Số chỗ dự kiến · '+capacity
  q('.invitebody .act').replaceChildren(link9('editor','Về bản nháp'))
 }
 if(page9==='editor'&&model9.draft)fields9(q('main form')).forEach((el,i)=>el.value=model9.draft[i])
}
queueMicrotask(setup9)
if(id==='edit')for(const slider of document.querySelectorAll('input'))slider.oninput=()=>q('.split img').style.filter='brightness('+q('#light').value+'%) contrast('+q('#contrast').value+'%)'
for(const img of document.querySelectorAll('.jr-reader[data-story-kind=community] :is(.jr-cover,.story-photo) img')){
 const tile=document.createElement('button')
 tile.type='button'
 tile.dataset.photo=''
 tile.setAttribute('aria-label',(eng?'Enlarge photo · ':'Xem ảnh lớn · ')+img.alt)
 img.replaceWith(tile)
 tile.append(img)
}
let tiles=Array.from(document.querySelectorAll('button[data-photo]'))
let current=0, resetPhoto
openPhoto=function(a){
 resetPhoto?.()
 tiles=Array.from(a.closest('.photos,.jr-reader').querySelectorAll('button[data-photo]'));current=tiles.indexOf(a)
 const im=a.querySelector('img')
 const wasOpen=dlg.open;show(im.alt,(current+1)+' / '+tiles.length,im.src)
 const view=dlg.querySelector('img')
 const pick=dlg.querySelector('button.go')
 if(pick){pick.hidden=a.dataset.private==='1';pick.style.display=pick.hidden?'none':''}
 view.style.filter=im.style.filter
 view.alt=im.alt;open8(a,wasOpen)
 view.style.cursor='pointer'
 view.onclick=()=>openPhoto(tiles[(current+1)%tiles.length])
}
dlg.addEventListener('keydown',e=>{
 if(!tiles.length || !['ArrowLeft','ArrowRight'].includes(e.key))return
 e.stopPropagation()
 openPhoto(tiles[(current+(e.key==='ArrowLeft'?-1:1)+tiles.length)%tiles.length])
})
// Session albums can arrive after the server-rendered event links.
const deferredAlbums=q('#jr-storage')
if(tiles.length||deferredAlbums){
 dlg.classList.add('photo-view')
 const photo=dlg.querySelector('img')
 const frame=document.createElement('div')
 frame.className='photo-frame'
 photo.replaceWith(frame)
 frame.append(photo)
 resetPhoto=window.bindPhotoGestures?.(photo, direction=>{
  if(tiles.length>1)openPhoto(tiles[(current+direction+tiles.length)%tiles.length])
 })
 const paging=document.createElement('div')
 paging.className='paging'
 for(const direction of [-1,1]){
 const btn=document.createElement('button')
 btn.textContent=eng?(direction<0?'Previous':'Next'):(direction<0?'Ảnh trước':'Ảnh sau')
 btn.onclick=()=>openPhoto(tiles[(current+direction+tiles.length)%tiles.length])
 paging.append(btn)
 }
 dlg.append(paging)
 if(deferredAlbums||q('[data-event] .photos')){
 const pick=document.createElement('button');pick.className='go';pick.textContent=eng?'Make a keepsake':'Tạo ảnh kỷ niệm'
 pick.onclick=()=>{const tile=tiles[current],moment=tile.closest('[data-event]');if(!moment)return
 window.photo4=tile.querySelector('img').src;window.event4=moment.dataset.event;window.context=window.event4;go(eng?'en-keepsake':'keepsake')}
 dlg.append(pick)
 }
}

for(const section of document.querySelectorAll('[data-set]'))section.hidden=section.dataset.set!==window.context
for(const tab of document.querySelectorAll('.tools a'))if(tab.dataset.go===id)tab.setAttribute('aria-current','page')
for(const a of document.querySelectorAll('.moment .act a'))if(a.dataset.go===id)a.remove()



;(()=>{const icons={"chevron-down": "<svg class=\"sym\" aria-hidden=\"true\"\n  xmlns=\"http://www.w3.org/2000/svg\"\n  width=\"24\"\n  height=\"24\"\n  viewBox=\"0 0 24 24\"\n  fill=\"none\"\n  stroke=\"currentColor\"\n  \n  stroke-linecap=\"round\"\n  stroke-linejoin=\"round\"\n>\n  <path d=\"m6 9 6 6 6-6\" />\n<\/svg>\n", "x": "<svg class=\"sym\" aria-hidden=\"true\"\n  xmlns=\"http://www.w3.org/2000/svg\"\n  width=\"24\"\n  height=\"24\"\n  viewBox=\"0 0 24 24\"\n  fill=\"none\"\n  stroke=\"currentColor\"\n  \n  stroke-linecap=\"round\"\n  stroke-linejoin=\"round\"\n>\n  <path d=\"M18 6 6 18\" />\n  <path d=\"m6 6 12 12\" />\n<\/svg>\n", "chevron-right": "<svg class=\"sym\" aria-hidden=\"true\"\n  xmlns=\"http://www.w3.org/2000/svg\"\n  width=\"24\"\n  height=\"24\"\n  viewBox=\"0 0 24 24\"\n  fill=\"none\"\n  stroke=\"currentColor\"\n  \n  stroke-linecap=\"round\"\n  stroke-linejoin=\"round\"\n>\n  <path d=\"m9 18 6-6-6-6\" />\n<\/svg>\n", "arrow-right": "<svg class=\"sym\" aria-hidden=\"true\"\n  xmlns=\"http://www.w3.org/2000/svg\"\n  width=\"24\"\n  height=\"24\"\n  viewBox=\"0 0 24 24\"\n  fill=\"none\"\n  stroke=\"currentColor\"\n  \n  stroke-linecap=\"round\"\n  stroke-linejoin=\"round\"\n>\n  <path d=\"M5 12h14\" />\n  <path d=\"m12 5 7 7-7 7\" />\n<\/svg>\n", "mail": "<svg class=\"sym\" aria-hidden=\"true\"\n  xmlns=\"http://www.w3.org/2000/svg\"\n  width=\"24\"\n  height=\"24\"\n  viewBox=\"0 0 24 24\"\n  fill=\"none\"\n  stroke=\"currentColor\"\n  \n  stroke-linecap=\"round\"\n  stroke-linejoin=\"round\"\n>\n  <path d=\"m22 7-8.991 5.727a2 2 0 0 1-2.009 0L2 7\" />\n  <rect x=\"2\" y=\"4\" width=\"20\" height=\"16\" rx=\"2\" />\n<\/svg>\n", "check": "<svg class=\"sym\" aria-hidden=\"true\"\n  xmlns=\"http://www.w3.org/2000/svg\"\n  width=\"24\"\n  height=\"24\"\n  viewBox=\"0 0 24 24\"\n  fill=\"none\"\n  stroke=\"currentColor\"\n  \n  stroke-linecap=\"round\"\n  stroke-linejoin=\"round\"\n>\n  <path d=\"M20 6 9 17l-5-5\" />\n<\/svg>\n", "images": "<svg class=\"sym\" aria-hidden=\"true\"\n  xmlns=\"http://www.w3.org/2000/svg\"\n  width=\"24\"\n  height=\"24\"\n  viewBox=\"0 0 24 24\"\n  fill=\"none\"\n  stroke=\"currentColor\"\n  \n  stroke-linecap=\"round\"\n  stroke-linejoin=\"round\"\n>\n  <path d=\"m22 11-1.296-1.296a2.4 2.4 0 0 0-3.408 0L11 16\" />\n  <path d=\"M4 8a2 2 0 0 0-2 2v10a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2\" />\n  <circle cx=\"13\" cy=\"7\" r=\"1\" fill=\"currentColor\" />\n  <rect x=\"8\" y=\"2\" width=\"14\" height=\"14\" rx=\"2\" />\n<\/svg>\n", "camera": "<svg class=\"sym\" aria-hidden=\"true\"\n  xmlns=\"http://www.w3.org/2000/svg\"\n  width=\"24\"\n  height=\"24\"\n  viewBox=\"0 0 24 24\"\n  fill=\"none\"\n  stroke=\"currentColor\"\n  \n  stroke-linecap=\"round\"\n  stroke-linejoin=\"round\"\n>\n  <path d=\"M13.997 4a2 2 0 0 1 1.76 1.05l.486.9A2 2 0 0 0 18.003 7H20a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V9a2 2 0 0 1 2-2h1.997a2 2 0 0 0 1.759-1.048l.489-.904A2 2 0 0 1 10.004 4z\" />\n  <circle cx=\"12\" cy=\"13\" r=\"3\" />\n<\/svg>\n", "user-round": "<svg class=\"sym\" aria-hidden=\"true\"\n  xmlns=\"http://www.w3.org/2000/svg\"\n  width=\"24\"\n  height=\"24\"\n  viewBox=\"0 0 24 24\"\n  fill=\"none\"\n  stroke=\"currentColor\"\n  \n  stroke-linecap=\"round\"\n  stroke-linejoin=\"round\"\n>\n  <circle cx=\"12\" cy=\"8\" r=\"5\" />\n  <path d=\"M20 21a8 8 0 0 0-16 0\" />\n<\/svg>\n", "clock": "<svg class=\"sym\" aria-hidden=\"true\"\n  xmlns=\"http://www.w3.org/2000/svg\"\n  width=\"24\"\n  height=\"24\"\n  viewBox=\"0 0 24 24\"\n  fill=\"none\"\n  stroke=\"currentColor\"\n  \n  stroke-linecap=\"round\"\n  stroke-linejoin=\"round\"\n>\n  <circle cx=\"12\" cy=\"12\" r=\"10\" />\n  <path d=\"M12 6v6l4 2\" />\n<\/svg>\n", "phone": "<svg class=\"sym\" aria-hidden=\"true\"\n  xmlns=\"http://www.w3.org/2000/svg\"\n  width=\"24\"\n  height=\"24\"\n  viewBox=\"0 0 24 24\"\n  fill=\"none\"\n  stroke=\"currentColor\"\n  \n  stroke-linecap=\"round\"\n  stroke-linejoin=\"round\"\n>\n  <path d=\"M13.832 16.568a1 1 0 0 0 1.213-.303l.355-.465A2 2 0 0 1 17 15h3a2 2 0 0 1 2 2v3a2 2 0 0 1-2 2A18 18 0 0 1 2 4a2 2 0 0 1 2-2h3a2 2 0 0 1 2 2v3a2 2 0 0 1-.8 1.6l-.468.351a1 1 0 0 0-.292 1.233 14 14 0 0 0 6.392 6.384\" />\n<\/svg>\n", "arrow-up": "<svg class=\"sym\" aria-hidden=\"true\"\n  xmlns=\"http://www.w3.org/2000/svg\"\n  width=\"24\"\n  height=\"24\"\n  viewBox=\"0 0 24 24\"\n  fill=\"none\"\n  stroke=\"currentColor\"\n  \n  stroke-linecap=\"round\"\n  stroke-linejoin=\"round\"\n>\n  <path d=\"m5 12 7-7 7 7\" />\n  <path d=\"M12 19V5\" />\n<\/svg>\n", "map-pin": "<svg class=\"sym\" aria-hidden=\"true\"\n  xmlns=\"http://www.w3.org/2000/svg\"\n  width=\"24\"\n  height=\"24\"\n  viewBox=\"0 0 24 24\"\n  fill=\"none\"\n  stroke=\"currentColor\"\n  \n  stroke-linecap=\"round\"\n  stroke-linejoin=\"round\"\n>\n  <path d=\"M20 10c0 4.993-5.539 10.193-7.399 11.799a1 1 0 0 1-1.202 0C9.539 20.193 4 14.993 4 10a8 8 0 0 1 16 0\" />\n  <circle cx=\"12\" cy=\"10\" r=\"3\" />\n<\/svg>\n", "chevron-left": "<svg class=\"sym\" aria-hidden=\"true\"\n  xmlns=\"http://www.w3.org/2000/svg\"\n  width=\"24\"\n  height=\"24\"\n  viewBox=\"0 0 24 24\"\n  fill=\"none\"\n  stroke=\"currentColor\"\n  \n  stroke-linecap=\"round\"\n  stroke-linejoin=\"round\"\n>\n  <path d=\"m15 18-6-6 6-6\" />\n<\/svg>\n", "calendar-days": "<svg class=\"sym\" aria-hidden=\"true\"\n  xmlns=\"http://www.w3.org/2000/svg\"\n  width=\"24\"\n  height=\"24\"\n  viewBox=\"0 0 24 24\"\n  fill=\"none\"\n  stroke=\"currentColor\"\n  \n  stroke-linecap=\"round\"\n  stroke-linejoin=\"round\"\n>\n  <path d=\"M8 2v3\" />\n  <path d=\"M16 2v3\" />\n  <rect x=\"3\" y=\"3\" width=\"18\" height=\"18\" rx=\"2\" />\n  <path d=\"M3 9h18\" />\n  <path d=\"M8 13h.01\" />\n  <path d=\"M12 13h.01\" />\n  <path d=\"M16 13h.01\" />\n  <path d=\"M8 17h.01\" />\n  <path d=\"M12 17h.01\" />\n  <path d=\"M16 17h.01\" />\n<\/svg>\n"};const motif=[["<svg class=\"art\" viewBox=\"0 0 154 154\" aria-hidden=\"true\"><path d=\"M2 123C27 139 71 127 50 110C33 96 23 132 60 119Q81 111 85 97\" stroke=\"var(--mint)\" stroke-width=\"4.4\" fill=\"none\" stroke-linecap=\"round\" stroke-linejoin=\"round\"/><path d=\"M76 96L48 34Q43 16 59 16Q68 15 75 49L79 21Q83 4 96 14Q103 20 96 50L111 28Q121 15 130 25Q137 34 125 48L95 99Z\" fill=\"var(--accent)\"/><path d=\"M70 81L100 86M65 71L107 75M82 66L74 39M92 66L102 42\" stroke=\"var(--leaf)\" stroke-width=\"3.4\" fill=\"none\" stroke-linecap=\"round\" stroke-linejoin=\"round\"/><path d=\"M73 88L99 92C96 119 68 112 73 88\" fill=\"var(--paper)\"/><path d=\"M22 56L11 48M30 40L24 25M17 77L5 79M129 71L146 66\" stroke=\"var(--paper)\" stroke-width=\"4\" fill=\"none\" stroke-linecap=\"round\" stroke-linejoin=\"round\"/></svg>", "<svg class=\"art\" viewBox=\"0 0 154 154\" aria-hidden=\"true\"><path d=\"M26 100C-4 70 17 33 65 29C120 24 149 62 124 94Q108 111 66 109L32 133L39 107Z\" fill=\"var(--mint)\"/><path d=\"M50 66C53 37 86 83 77 86C67 89 93 33 109 56Q124 75 72 96C36 109 14 122 -6 120\" stroke=\"var(--leaf)\" stroke-width=\"4.6\" fill=\"none\" stroke-linecap=\"round\" stroke-linejoin=\"round\"/><path d=\"M108 26L116 10M125 35L141 24M135 48L149 47\" stroke=\"var(--accent)\" stroke-width=\"5\" fill=\"none\" stroke-linecap=\"round\" stroke-linejoin=\"round\"/></svg>", "<svg class=\"art\" viewBox=\"0 0 154 154\" aria-hidden=\"true\"><path d=\"M78 89Q67 24 138 18Q147 78 78 89Z\" fill=\"var(--mint)\"/><path d=\"M73 111Q9 108 17 52Q72 55 73 111Z\" fill=\"var(--accent)\"/><path d=\"M78 133Q71 83 116 39M79 115Q60 78 32 68\" stroke=\"var(--leaf)\" stroke-width=\"4\" fill=\"none\" stroke-linecap=\"round\" stroke-linejoin=\"round\"/><path d=\"M116 39Q68 74 78 132Q76 97 32 68\" stroke=\"var(--paper)\" stroke-width=\"3.5\" fill=\"none\" stroke-linecap=\"round\" stroke-linejoin=\"round\"/><path d=\"M19 132Q65 123 136 132M37 141L98 139M53 26L45 12M70 28L76 10\" stroke=\"var(--paper)\" stroke-width=\"4\" fill=\"none\" stroke-linecap=\"round\" stroke-linejoin=\"round\"/></svg>"], ["<svg class=\"art\" viewBox=\"0 0 154 154\" aria-hidden=\"true\"><path d=\"M2 123C27 139 71 127 50 110C33 96 23 132 60 119Q81 111 85 97\" stroke=\"var(--leaf)\" stroke-width=\"4.4\" fill=\"none\" stroke-linecap=\"round\" stroke-linejoin=\"round\"/><path d=\"M76 96L48 34Q43 16 59 16Q68 15 75 49L79 21Q83 4 96 14Q103 20 96 50L111 28Q121 15 130 25Q137 34 125 48L95 99Z\" fill=\"var(--accent)\"/><path d=\"M70 81L100 86M65 71L107 75M82 66L74 39M92 66L102 42\" stroke=\"var(--paper)\" stroke-width=\"3.4\" fill=\"none\" stroke-linecap=\"round\" stroke-linejoin=\"round\"/><path d=\"M73 88L99 92C96 119 68 112 73 88\" fill=\"var(--ink)\"/><path d=\"M22 56L11 48M30 40L24 25M17 77L5 79M129 71L146 66\" stroke=\"var(--ink)\" stroke-width=\"4\" fill=\"none\" stroke-linecap=\"round\" stroke-linejoin=\"round\"/></svg>", "<svg class=\"art\" viewBox=\"0 0 154 154\" aria-hidden=\"true\"><path d=\"M26 100C-4 70 17 33 65 29C120 24 149 62 124 94Q108 111 66 109L32 133L39 107Z\" fill=\"var(--leaf)\"/><path d=\"M50 66C53 37 86 83 77 86C67 89 93 33 109 56Q124 75 72 96C36 109 14 122 -6 120\" stroke=\"var(--mint)\" stroke-width=\"4.6\" fill=\"none\" stroke-linecap=\"round\" stroke-linejoin=\"round\"/><path d=\"M108 26L116 10M125 35L141 24M135 48L149 47\" stroke=\"var(--accent)\" stroke-width=\"5\" fill=\"none\" stroke-linecap=\"round\" stroke-linejoin=\"round\"/></svg>", "<svg class=\"art\" viewBox=\"0 0 154 154\" aria-hidden=\"true\"><path d=\"M78 89Q67 24 138 18Q147 78 78 89Z\" fill=\"var(--leaf)\"/><path d=\"M73 111Q9 108 17 52Q72 55 73 111Z\" fill=\"var(--accent)\"/><path d=\"M78 133Q71 83 116 39M79 115Q60 78 32 68\" stroke=\"var(--ink)\" stroke-width=\"4\" fill=\"none\" stroke-linecap=\"round\" stroke-linejoin=\"round\"/><path d=\"M116 39Q68 74 78 132Q76 97 32 68\" stroke=\"var(--ink)\" stroke-width=\"3.5\" fill=\"none\" stroke-linecap=\"round\" stroke-linejoin=\"round\"/><path d=\"M19 132Q65 123 136 132M37 141L98 139M53 26L45 12M70 28L76 10\" stroke=\"var(--ink)\" stroke-width=\"4\" fill=\"none\" stroke-linecap=\"round\" stroke-linejoin=\"round\"/></svg>"]];function glyph(g,t){return motif[g===1?0:1][t]}
const root=q('main'),page=id.replace(/^en-/,''),lang=eng?'en-':'',body=document.body,txt=(vi,en)=>eng?en:vi
body.dataset.page=page
const one=s=>root.querySelector(s),each=(s,fn)=>root.querySelectorAll(s).forEach(fn)
const pic=(k,alt='')=>'<img src="'+window.asset(k)+'" alt="'+alt+'">'
const put=(el,where,markup)=>el?.insertAdjacentHTML(where,markup)
const link=(to,label,css='textlink')=>'<a href="#'+to+'" class="'+css+'" data-go="'+lang+to+'">'+label+'</a>'
const mark=t=>'<span class="mark">'+glyph(1,t)+'</span>'
const stroke='<svg class="thread" aria-hidden="true" viewBox="0 0 240 108"><path d="M-10 85C23 43 120 106 120 48C120 10 44 50 87 71C134 99 167 40 252 65" stroke="currentColor" stroke-width="4" stroke-linecap="round" fill="none"/></svg>'

const program=['connect','heart','green'].indexOf(page)
if(program>=0){
 const fig=one('.spread figure')
 put(fig,'beforeend',mark(program))
 each('.spread h1 em',e=>{e.previousElementSibling?.remove();e.classList.add('sub')})
}
if(page==='home'){
 each('.wall button',(e,i)=>{const target=['music','mother','father'][i];e.onclick=null;e.dataset.go=lang+target;put(e,'beforeend','<span>'+e.querySelector('img').alt+'</span>')})
}
if(page==='about'||page==='faq'){
 each('.rows a',(e,i)=>{if(i<3)put(e,'afterbegin',mark(i))})
}
if(one('.essay')){
 const fig=one('.portrait'),text=one('.essay .intro'),date=text.querySelector('small'),place=fig.querySelector('figcaption')
 const [when,name]=date.textContent.split(/\s+\/\s+/).map(t=>t.trim())
 date.textContent=name||when
 put(text.querySelector('h1'),'afterend','<div class="stamp"><span>'+icons['calendar-days']+'</span><span>'+icons['map-pin']+'</span></div>')
 const stamps=text.querySelectorAll('.stamp span');stamps[0].append(when);stamps[1].append(place.textContent)
 place.remove();put(fig,'beforeend',stroke)
 put(one('.essay .go'),'beforeend',icons.images)
 put(one('.essay+.rail'),'beforebegin','<h2 class="subhead">'+txt('Ảnh chọn lọc','Selected photographs')+'</h2>')
 each('.essay~.rail img',(el,i)=>{const b=document.createElement('button');b.setAttribute('aria-label',txt('Xem bộ ảnh','View photos'));b.dataset.go=one('.essay .go').dataset.go;el.replaceWith(b);b.append(el)})
}
each('.moment summary .toggle',el=>put(el,'beforeend',icons['chevron-down']))
each('.jr-mast .textlink',el=>put(el,'afterbegin',icons.camera))
each('.moment .stack img',el=>el.alt='')

if(page==='inbox'){
 const recipient=one('form select')
 const heading=one('h1'),intro=one('.intro p'),kicker=one('small')
 const original=[heading.textContent,intro.textContent,kicker.textContent]
 const render=()=>{
  const team=recipient.selectedIndex===1
  heading.textContent=team?txt('Nhắn ban điều phối','Message the organisers'):original[0]
  intro.textContent=team?window.eventData?.title||'':original[1]
  kicker.textContent=team?'HolaRise':original[2]
 }
 if(window.messageTeam)recipient.selectedIndex=1
 recipient.addEventListener('change',render)
 render()
}
if(page==='reserve')put(one('.intro'),'beforebegin',glyph(0,0))
if(page==='keepsake'){
 if(window.photo4 && ['father','hill','music','mother'].includes(window.event4)){
 const keys={father:'fatherset',hill:'hillset',mother:'album',music:'concert'}
 const k=window.event4,back=one('.after4 .textlink')
 one('.post4 > img').src=window.photo4
 const source=new DOMParser().parseFromString(window.album4(lang+keys[k]),'text/html')
 const meta=source.querySelector('.moment-copy')
 one('.post4 strong').textContent=one('.post4 > img').alt=meta.querySelector('strong').textContent
 one('.post4 small').textContent=meta.querySelector('small').textContent.split('·')[0].trim()
 back.dataset.go=lang+keys[k];back.href='#'+back.dataset.go
 }
 one('#swap').onclick=()=>{
 const wide=one('.post4').classList.toggle('wide')
 one('#swap').textContent=wide?txt('Đổi sang 9∶16','Switch to 9∶16'):txt('Đổi sang 4∶5','Switch to 4∶5')
}
}

if(['invite','postponed','cancelled'].includes(page)){
 each('.facts>*',(el,i)=>put(el,'afterbegin',icons[['clock','map-pin','check'][i]]||''))

}
if(page==='schedule'||page==='upcoming'){
 put(one('[data-green] h2'),'beforebegin',mark(2))
 each('.next-event small',el=>put(el,'afterbegin',icons.clock))
 put(one('.cal figure'),'beforeend',stroke)
}
const imageLeft={register:'h1',login:'f2',join:'f2',reset:'a20',apply:'a18',inbox:'h1',profile:'p8',contact:'a27',feedback:'a27',reflection:'m8',remove:'h2',staff:'p2',policy:'m6',privacy:'m6',ticket:'h0'}
if(imageLeft[page]&&!one('.formgrid img'))put(one('.formgrid>div:first-child'),'beforeend','<figure class="asidephoto">'+pic(imageLeft[page])+'</figure>')
if(['confirmed','pending','install','calendar','zalo','shift'].includes(page)){
 put(one('h1,h2'),'beforebegin','<span class="flag">'+icons[({confirmed:'check',pending:'clock',calendar:'calendar-days',zalo:'phone',install:'phone',shift:'user-round'})[page]||'check']+'</span>')
}
if(['card'].includes(page)){
 const box=one('.poster')
 if(box){box.innerHTML=pic('logo','HolaRise')+'<div>'+txt('Thành viên','Member')+'</div>'+stroke}
}
if(['account','member'].includes(page)){
 const panel=one('.band')
 if(panel&&!panel.querySelector('img')){panel.classList.add('panorama');put(panel,'afterbegin',pic('a11'))}
 each('.personal .rows a',(el,i)=>put(el,'afterbegin',icons[['user-round','images','mail','phone','check','clock'][i]]||''))
}
if(page==='upload'){
 const select=one('[data-event-select]')
 if(select){
 const preview=document.createElement('figure');preview.className='strip7'
 const renderAlbum=()=>{
 const node=new DOMParser().parseFromString(window.album4(lang+({father:'fatherset',hill:'hillset',music:'concert',mother:'album'}[select.selectedOptions[0]?.dataset.alias||select.value])),'text/html')
 preview.innerHTML=[...node.querySelectorAll('[data-photo] img')].slice(0,3).map(i=>pic(i.getAttribute('src').replaceAll('@',''))).join('')
 }
 one('.intro').after(preview);renderAlbum();select.addEventListener('change',renderAlbum)
 }
}
if(page==='bio'){
 put(one('.intro'),'beforebegin',pic('logo','HolaRise'))
}
if(root.classList.contains('ops')){
 const tools=one('.tools')
 put(tools,'afterbegin','<a class="deskmark" data-go="admin" href="#admin">'+pic('logo','HolaRise')+'</a>')
 const add=[['tasks','Công việc'],['staffmail','Hộp thư'],['members','Thành viên'],['settings','Cài đặt']]
 for(let [k,n] of add)put(tools,'beforeend',link(k,n,'tab extra'))
 each('.tools .tab',(el,i)=>{if(el.dataset.go===page)el.setAttribute('aria-current','page');put(el,'afterbegin',icons[['user-round','calendar-days','check','images','clock','mail','user-round','chevron-down'][i]])})
 if(page==='metrics')put(one('.band h2'),'beforebegin',icons['calendar-days'])
 if(page==='vault'||page==='moderate'||page==='edit'){
   const keys={hill:'h2',father:'f11',music:'a17',mother:'m8'}
   const img=one('.split img');if(img)img.src=window.asset(keys[window.context]||'p4')
   if(page==='moderate'&&one('form small'))one('form small').textContent=txt('Ảnh đang chờ duyệt','Pending review')
 }
}
each('input[type=file]',el=>{
 const label=el.closest('label')
 label.classList.add('filepicker')
 put(label,'afterbegin',icons.images)
 put(label,'beforeend','<span class="chosen" aria-live="polite"></span>')
 el.addEventListener('change',()=>{
   const n=el.files.length
   label.querySelector('.chosen').textContent=n?n+txt(' ảnh',n===1?' photo':' photos'):''
 })
})
document.querySelectorAll('form').forEach(f=>{
 f.noValidate=true
 const fields=[...f.querySelectorAll('input,select,textarea')]
 const output=f.querySelector('output')
 const submit=f.querySelector('button.go,button[type=submit]')
 if(!submit)return
 const prev=submit.innerHTML
 fields.forEach((el,i)=>{
  el.removeAttribute('placeholder')
  el.oninput=()=>{el.removeAttribute('aria-invalid');el.removeAttribute('aria-describedby');el.closest('label')?.querySelector('.issue')?.remove();if(output)output.hidden=true}
 })
 f.onsubmit=e=>{
  e.preventDefault()
  let problem=null
  for(const el of fields){
   if(!el.isConnected||el.disabled)continue
   el.oninput()
   const wrong=el.type==='tel'&&el.value&&!/^\+?\d{9,15}$/.test(el.value.replace(/[ .-]/g,''))
   if(!el.validity.valid||el.required&&!el.value.trim()||wrong){
    const m=document.createElement('span');m.id='err-'+[...document.querySelectorAll('input,select,textarea')].indexOf(el);m.className='issue'
    if(el.type==='checkbox')m.textContent=txt('Vui lòng xác nhận.','Please confirm.')
    else if(wrong)m.textContent=txt('Nhập số điện thoại có từ 9 đến 15 chữ số.','Enter a phone number with 9 to 15 digits.')
    else if(el.type==='email')m.textContent=txt('Nhập địa chỉ email hợp lệ.','Enter a valid email address.')
    else if(el.validity.typeMismatch)m.textContent=txt('Kiểm tra định dạng.','Check the format.')
    else if(page==='reserve')m.textContent=el.type==='tel'?txt('Nhập số điện thoại hoặc Zalo.','Enter your phone or Zalo number.'):txt('Nhập tên bạn.','Enter your name.')
    else m.textContent=txt('Vui lòng điền mục này.','Complete this field.')
    el.setAttribute('aria-invalid','true');el.setAttribute('aria-describedby',m.id);el.closest('label')?.append(m);problem??=el
   }
  }
  if(problem){problem.focus();return}
  submit.disabled=true;submit.textContent=txt('Đang xử lý…','Working…')
  window.live.submit(window,f).finally(()=>{submit.disabled=false;if(submit.dataset.label)submit.textContent=submit.dataset.label;else submit.innerHTML=prev})
 }
})
})();
window.programme.mount()
const qImg=el=>el?.querySelector('img')
all('.wall button').forEach(b=>b.setAttribute('aria-label',qImg(b).alt))
let photoOpener=null,photoFade,previous
function fromTile(tile){
 const r=tile.getBoundingClientRect(),d=dlg.getBoundingClientRect()
 return 'translate('+(r.x+r.width/2-d.x-d.width/2)+'px,'+(r.y+r.height/2-d.y-d.height/2)+'px) scale('+Math.max(.12,Math.min(.92,r.width/d.width))+')'
}
function open8(tile,wasOpen){
 if(!wasOpen)photoOpener=tile
 photoFade?.cancel()
 if(reduced.matches)return
 const way=tiles.indexOf(tile)<tiles.indexOf(previous)?-1:1
 const frames=wasOpen
  ?[{translate:way*10+'% 0',opacity:.34,scale:'.98'},{translate:'0 0',opacity:1,scale:'1'}]
  :[{transform:fromTile(tile),opacity:.2},{transform:'none',opacity:1}]
 photoFade=(wasOpen?qImg(dlg):dlg).animate(frames,{duration:wasOpen?355:495,easing:'cubic-bezier(.19,1,.25,1)'})
 previous=tile
}
reduced.addEventListener('change',()=>{if(reduced.matches)photoFade?.cancel()})
dlg.addEventListener('close',()=>{
 if(dlg.open)return
 photoFade?.cancel()
 photoOpener?.focus({preventScroll:true})
 photoOpener=previous=null
})
const strip=q('.film7')
if(strip){
 const pause=document.createElement('button')
 pause.className='pause8';pause.type='button'
 pause.setAttribute('aria-controls','film8');strip.id='film8'
 function syncStrip(){
  const paused=strip.classList.contains('stopped8')
  pause.setAttribute('aria-label',paused?(eng?'Play photos':'Chạy dải ảnh'):(eng?'Pause photos':'Tạm dừng dải ảnh'))
  pause.innerHTML='<svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true"><path fill="currentColor" d="'+(paused?'M4 2L14 8 4 14Z':'M4 2h3v12H4zM9 2h3v12H9z')+'"/></svg>'
 }
 pause.onclick=()=>{strip.classList.toggle('stopped8');syncStrip()}
 syncStrip();strip.after(pause)
}

}
}
