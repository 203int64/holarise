window.setupRise=function(){
const q=s=>document.querySelector(s),h=q('header'),hamb=q('#hamb'),nav=q('nav'),drop=q('nav details'),credit=q('.credit')||document.createElement('details'),dlg=q('dialog')
let v=document.body.classList[0],reduced=matchMedia('(prefers-reduced-motion:reduce)')
let i=1
const word=q('.slogan span')
function jump(){
if(reduced.matches||document.hidden||scrollY>innerHeight)return
word.textContent=(eng?['connect.','listen.','give back.']:['kết nối.','đối thoại.','góp sức.'])[i++%3]
word.animate([{transform:'translateY(.7em)',opacity:0},{transform:'translateY(-.12em)',opacity:1,offset:.66},{transform:'translateY(0)',opacity:1}],{duration:580,easing:'ease-out'})
}
if(word)setInterval(jump,2700)
const panels=[...document.querySelectorAll('.hero,.dark,footer,.partner')]
const summary=drop.querySelector('summary')
nav.querySelectorAll(':scope > button,:scope > a:not(.drawer-en),summary').forEach(el=>{
 const mask=document.createElement('span'),track=document.createElement('span')
 mask.className='roll';track.className='track'
 track.dataset.label=track.textContent=el.textContent
 mask.append(track);el.replaceChildren(mask)
})
let hoverTimer,autoOpened=false
function stopHover(){clearTimeout(hoverTimer)}
drop.addEventListener('pointerenter',e=>{
 if(e.pointerType!=='mouse'||innerWidth<=980||nav.inert)return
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

// Keep the floating assistant clear of account and language controls on phones.
const footer=q('.site-footer')
if(footer && 'IntersectionObserver' in window){
 const observer=new IntersectionObserver(([entry])=>{
   document.body.classList.toggle('at-footer',entry.isIntersecting)
 })
 observer.observe(footer)
}

const up=q('#up')
function syncReadingProgress(){
 const distance=document.documentElement.scrollHeight-innerHeight
 up.hidden=innerWidth<761||scrollY<=440||distance<=0
 if(up.hidden)return
 const progress=scrollY>=distance-1?100:100*scrollY/distance
 up.style.setProperty('--reading-progress',progress.toFixed(2)+'%')
}
addEventListener('resize',syncReadingProgress)
if('ResizeObserver' in window)new ResizeObserver(syncReadingProgress).observe(document.body)

function onScroll(){
syncReadingProgress()
const compact=scrollY>48
if(compact!==h.classList.contains('sc')){
if(innerWidth>980){drop.open=false;h.classList.remove('expanded');hamb.textContent='=';hamb.setAttribute('aria-expanded','false');hamb.setAttribute('aria-label','Mở menu')}
h.classList.toggle('sc',compact)
}
if(innerWidth>980)nav.inert=compact&&!h.classList.contains('expanded')
h.classList.toggle('over',panels.some(el=>{const r=el.getBoundingClientRect();return r.top<=38&&r.bottom>38&&getComputedStyle(el).color.match(/rgb[(]2[0-9][0-9],/) }))
}
addEventListener('scroll',onScroll,{passive:true});onScroll()

function menu(on){const desktop=innerWidth>980
h.classList.toggle('expanded',desktop&&on)
h.classList.toggle('open',!desktop&&on);if(on)nav.scrollTop=0
nav.inert=desktop&&h.classList.contains('sc')&&!on
hamb.textContent=on?'×':'=';hamb.setAttribute('aria-expanded',on);hamb.setAttribute('aria-label',on?'Đóng menu':'Mở menu');if(!on)drop.open=false;document.body.style.overflow=on&&!desktop?'hidden':'';up.inert=q('main').inert=q('footer').inert=on&&!desktop}
hamb.onclick=()=>{menu(!h.matches('.open,.expanded'));if(h.matches('.open'))nav.querySelector('button').focus({preventScroll:true})}
up.addEventListener('click',e=>{
 e.preventDefault()
 menu(false)
 window.scrollTo({top:0,behavior:reduced.matches?'instant':'smooth'})
})
matchMedia('(min-width:981px)').addEventListener('change',()=>menu(false))
document.addEventListener('click',e=>{let link=e.target.closest('a[href]');if(e.defaultPrevented)return;if(link&&link.hash&&link.getAttribute('href').startsWith('#')){e.preventDefault();menu(false);q(link.hash)?.scrollIntoView()}if(!drop.contains(e.target))drop.open=false;if(!credit.contains(e.target))credit.open=false;if(e.target.closest('nav a,nav button,.brand')||(!h.contains(e.target)&&h.matches('.expanded')))menu(false)})
document.addEventListener('keydown',e=>{if(e.key==='Tab'&&h.classList.contains('open')){if(e.target===hamb&&!e.shiftKey){e.preventDefault();q('.brand').focus()}else if(e.target===q('.brand')&&e.shiftKey){e.preventDefault();hamb.focus()}}if(e.key==='Escape'){if(drop.open)drop.open=false;else if(h.matches('.open,.expanded')){menu(false);hamb.focus()}credit.open=false}})
credit.onpointerenter=e=>{if(e.pointerType==='mouse')credit.open=true};credit.onpointerleave=e=>{if(e.pointerType==='mouse')credit.open=false}
function show(title,copy,photo){q('dialog h3').textContent=title;q('dialog p').textContent=copy;let img=q('dialog img');img.hidden=!photo;img.style.display=photo?'block':'none';if(photo)img.src=photo;dlg.showModal()}
q('dialog button').onclick=()=>dlg.close()
dlg.onclick=e=>{if(e.target===dlg)dlg.close()}
document.querySelectorAll('.wall button').forEach(b=>b.onclick=()=>show(b.firstChild.alt,'',b.firstChild.src))
const all=(s,root=document)=>Array.from(root.querySelectorAll(s))
const ease='cubic-bezier(.18,.78,.18,1)'
function play(el,frames,duration,delay=0,easing=ease){
 if(!el||reduced.matches||!el.animate)return
 return el.animate(frames,{duration,delay,easing,fill:'backwards'})
}
const id=document.body.dataset.id,eng=document.documentElement.lang==='en'
const sheet=q('#proposal'),invitation=q('#partner .propose')
if(sheet){
 let opener,closing=false,animation,downOnBackdrop=false
 const narrow=matchMedia('(max-width:760px)')
 const onOutside=e=>{const r=sheet.getBoundingClientRect();return e.target===sheet&&(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)}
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
     const inMenu=h.matches('.open,.expanded')&&h.contains(el)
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
const paths={'gioi-thieu/':'about','gioi-thieu/#holaconnect':'connect','gioi-thieu/#holaheart':'heart','gioi-thieu/#holagreen':'green','lich-hoat-dong/':'schedule','hanh-trinh/':'journey','bio/':'bio','chinh-sach/':'policy','tham-gia/':'partner','tham-gia/?tab=member':'login','en/':eng?'home':'en-home'}
const go=key=>window.go(key)
document.addEventListener('click',e=>{
 let a=e.target.closest('[data-go],a,[data-info],[data-photo],[data-task]')
 if(!a)return
 let href=a.getAttribute('href')||'',key=a.dataset.go||paths[href.replace('https://holarise.org/','')]||({about:'about',agenda:'schedule',feedback:'feedback',install:'install',account:'login',english:'en-home'})[a.dataset.info]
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
 if(a.hasAttribute('data-photo'))openPhoto(a)
},true)
if(id==='edit')for(const slider of document.querySelectorAll('input'))slider.oninput=()=>q('.split img').style.filter='brightness('+q('#light').value+'%) contrast('+q('#contrast').value+'%)'
if(eng)new MutationObserver(()=>hamb.setAttribute('aria-label',hamb.ariaExpanded==='true'?'Close menu':'Open menu')).observe(hamb,{attributes:true,attributeFilter:['aria-expanded']})

let tiles=Array.from(document.querySelectorAll('button[data-photo]'))
let current=0
function openPhoto(a){
 tiles=Array.from(a.closest('.photos').querySelectorAll('button[data-photo]'));current=tiles.indexOf(a)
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
if(tiles.length){
 dlg.classList.add('photo-view')
 const paging=document.createElement('div')
 paging.className='paging'
 for(const direction of [-1,1]){
 const btn=document.createElement('button')
 btn.textContent=eng?(direction<0?'Previous':'Next'):(direction<0?'Ảnh trước':'Ảnh sau')
 btn.onclick=()=>openPhoto(tiles[(current+direction+tiles.length)%tiles.length])
 paging.append(btn)
 }
 dlg.append(paging)
 if(q('[data-event] .photos')){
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
each('.archive .mast .textlink',el=>put(el,'afterbegin',icons.camera))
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
    m.textContent=el.type==='checkbox'?txt('Vui lòng xác nhận.','Please confirm.'):wrong&&el.value?txt('Kiểm tra số điện thoại.','Check the phone number.'):el.validity.typeMismatch?txt('Kiểm tra định dạng.','Check the format.'):txt('Vui lòng điền mục này.','Complete this field.')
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
const main=q('main'),ops=main.classList.contains('ops'),small=matchMedia('(max-width:760px)')
const live=new Set(),effects=new Map(),active=new WeakMap()
const out='cubic-bezier(.19,1,.25,1)',smooth='cubic-bezier(.65,0,.22,1)'
function run(el,frames,ms,delay=0,curve=out){
 if(!el||reduced.matches||!el.animate)return
 const a=el.animate(frames,{duration:ms,easing:curve,delay,fill:'backwards'})
 live.add(a)
 a.onfinish=a.oncancel=()=>live.delete(a)
 return a
}
const stagger=(i,n=4)=>Math.min(n,i)*(ops?25:65)
function rise(el,delay=0,y=22,duration=580){
 run(el,[{opacity:0,translate:'0 '+y+'px'},{opacity:1,translate:'0 0'}],duration,delay)
}
function draw(path,ms=800,delay=0){
 if(!path||reduced.matches)return
 const l=path.getAttribute('pathLength')||Math.ceil(path.getTotalLength())+2
 run(path,[{strokeDasharray:l+' '+l,strokeDashoffset:l},{strokeDasharray:l+' '+l,strokeDashoffset:0}],ms,delay,'cubic-bezier(.38,0,.2,1)')
}
function words(el){
 if(!el||el.querySelector('a,button')||ops)return rise(el,0,9,270)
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
 run(el,[{clipPath:'inset(68% 9% 14% 9% round 42px)',opacity:0},{opacity:1,offset:.46},{opacity:1,clipPath:'inset(0 0 0 0 round 0px)'}],890,lag,'cubic-bezier(.25,.78,.18,1)')
 const img=el.matches('img')?el:el.querySelector('img')
 run(img,[{scale:'1.12'},{scale:'1'}],1120,lag)
}
function sketch(svg,delay=0){
 if(!svg||reduced.matches||svg.getAnimations({subtree:true}).some(a=>live.has(a)))return
 const paths=all('path',svg),kind=paths[0]?.getAttribute('d')?.slice(0,4)
 function pop(node,wait,origin='50% 80%',tilt=0){
  node.style.transformOrigin=origin
  run(node,[{transform:'scale(.08) rotate('+tilt+'deg)',opacity:0},{transform:'scale(1.09) rotate(-3deg)',opacity:1,offset:.65},{transform:'none',opacity:1}],650,delay+wait,'cubic-bezier(.24,.78,.28,1)')
 }
 if(kind==='M2 1'){
  draw(paths[0],730,delay)
  for(const p of paths.slice(1,4)){
   p.style.transformOrigin='55% 65%'
   run(p,[{transform:'translate(-38px,31px) rotate(-62deg) scale(.45)',opacity:0},{transform:'translate(4px,-7px) rotate(14deg)',opacity:1,offset:.65},{transform:'none',opacity:1}],780,delay+65,'cubic-bezier(.3,.82,.24,1)')
  }
  pop(paths[4],480,'50% 45%')
 }else if(kind==='M26 '){
  pop(paths[0],0,'30% 80%',-18);draw(paths[1],840,delay+185);pop(paths[2],540)
 }else{
  pop(paths[1],130,'48% 72%',32);pop(paths[0],270,'50% 58%',-30)
  draw(paths[2],670,delay+85);draw(paths[3],650,delay+165);pop(paths[4],320)
 }
}
const onView=(selector,fn)=>all(selector).forEach((e,i)=>effects.set(e,()=>fn(e,i)))
onView('#arrival .copy h2,#programs h2,#gallery h2,.duet :is(h1,h2),.inner h1,.inner .band h2,.inner .hello h2,.inner .empty h2,.inner .subhead',words)
onView('.spread4 .copy p,.duet-copy p,.inner .intro>p,.inner .intro>small,.inner .facts,.inner .stamp,.inner .meeting,.inner .act,.inner .intro+form,.inner .after4 .copy p,.inner .filters,.inner .cal .empty,.inner .tools,.inner .qa details,.inner .feedbackState,.inner .authfold,.inner .legal,.inner .opslink,.inner .worklist>div,.inner .rows>a,.inner .next-event,.inner .personal aside,.inner .split dl,.inner .tabs,.inner .pill,.inner .ticket,.inner .flag',(e,i)=>rise(e,stagger(i%4),ops?9:16,ops?240:460))
onView('.inner form',e=>rise(e,0,12,310))
onView('.inner .feedbackState.success svg path,.inner .flag svg path',p=>draw(p,450,80))
onView('.today',e=>{rise(e);run(e,[{clipPath:'inset(0 80% 0 0)'},{clipPath:'inset(0)'}],620)})
onView('.photos4',el=>{
 all('.shot4',el).forEach((a,i)=>{
  const x=[5,-49,54][i],y=[14,-27,-44][i],angle=[8,-19,19][i]
  run(a,[{translate:x+'% '+y+'%',rotate:angle+'deg',scale:'.76',opacity:0},{opacity:1,offset:.38},{translate:'0 0',rotate:'0deg',scale:'1',opacity:1}],1010,i*142,'cubic-bezier(.2,.86,.22,1)')
  run(qImg(a),[{scale:'1.16'},{scale:'1'}],1350,i*128)
 })
 draw(el.querySelector('path'),750,415)
})
function qImg(el){return el?.querySelector('img')}
onView('#programs .list',list=>all('article',list).forEach((el,i)=>{
 const t=i*(small.matches?400:420)
 run(el.querySelector('.rule'),[{scale:'0 1'},{scale:'1 1'}],720,t)
 rise(el.querySelector('h3'),t+80)
 rise(el.querySelector('p'),t+155,16)
 sketch(el.querySelector('svg'),t+45)
}))
onView('main .mark .art,main .formgrid>.art,main .formgrid>div>.art',(el,i)=>sketch(el,i*65+125))
onView('.wall button,.duet figure,.inner .spread figure:not(.cluster),.inner .cluster img,.inner .portrait,.inner .cover figure,.inner .rail img,.inner .cal figure,.inner .asidephoto,.inner .panorama>img,.inner .after4>figure,.inner .recovery7 figure,.inner .strip7 img,.inner .split>div>img,.inner .split>figure',develop)
onView('main .poster,.inner .post4',e=>run(e,[{opacity:0,transform:'perspective(950px) rotateY(-24deg) rotateZ(-5deg) translateY(55px) scale(.86)'},{opacity:1,transform:'none'}],820))
onView('main .thread path,main .shuttle path[stroke-dasharray]',p=>draw(p,940,170))
onView('main .moment', (el,i)=>{
 rise(el,stagger(i%3),18,460)
 all('.stack img',el).forEach((img,j)=>run(img,[{rotate:(j===0?13:-10)+'deg',translate:'0 12%',opacity:0},{rotate:'0deg',translate:'0 0',opacity:1}],670,stagger(i%3)+j*67))
})
onView('main .photos',el=>all('button',el).slice(0,10).forEach((btn,j)=>rise(btn,stagger(j,6),15,425)))
onView('.film7',el=>run(el,[{opacity:0,translate:'8% 0'},{opacity:1,translate:'0 0'}],950))
const observer='IntersectionObserver'in window?new IntersectionObserver(entries=>{
 for(const entry of entries){
  if(!entry.isIntersecting)continue
  observer.unobserve(entry.target)
  if(!reduced.matches)effects.get(entry.target)?.()
 }
},{rootMargin:'0px 0px -3% 0px'}):null
for(const el of effects.keys())observer?.observe(el)
if(!effects.size||(!q('.hero')&&!q('main h1,main .band,main .poster,main .moment,main .duet')))rise(main,0,12,320)
all('#programs article,.feature7 .mark').forEach(el=>el.addEventListener('pointerenter',e=>{
 if(e.pointerType==='mouse')sketch(el.querySelector('.art'))
}))
all('.wall button').forEach(b=>b.setAttribute('aria-label',qImg(b).alt))
// Allow a scene to be replayed without reloading, moving focus or clearing a form.
window.reveal8=()=>{
 if(reduced.matches)return
 if(dlg.open){rise(qImg(dlg),0,12,340);return}
 if(sheet?.open){rise(sheet.querySelector('form'),0,10,290);return}
 for(const a of [...live])a.cancel()
 for(const [el,anim] of effects){
  const r=el.getBoundingClientRect()
  if(r.height&&r.bottom>0&&r.top<innerHeight)anim()
 }
}
function settle(){
 for(const a of live)a.cancel()
 for(const finish of [...pending.values()])finish()
}
const pending=new Map()
reduced.addEventListener('change',()=>{if(reduced.matches)settle()})
addEventListener('pagehide',()=>{observer?.disconnect();settle()},{once:true})
// Measure current expansion before changing direction. Keep native keyboard disclosure.
for(const el of all('main details')){
 const summary=el.querySelector('summary')
 if(!summary)continue
 let anim,wants=el.open
 summary.addEventListener('click',e=>{
  if(reduced.matches||!el.animate)return
  e.preventDefault()
  wants=anim?!wants:!el.open
  const from=el.getBoundingClientRect().height
  anim?.cancel()
  el.style.overflow='clip'
  el.open=false
  const shut=el.getBoundingClientRect().height
  el.open=true
  const to=wants?el.getBoundingClientRect().height:shut
  const a=anim=el.animate([{height:from+'px'},{height:to+'px'}],{duration:wants?425:275,easing:wants?out:smooth})
  const finish=()=>{
   if(anim!==a)return
   el.open=wants;anim=null;a.cancel();pending.delete(el);el.style.overflow=''
  }
  pending.set(el,finish);a.onfinish=finish
  if(wants){
   const grid=el.querySelector('.photos')
   if(grid){observer?.unobserve(grid);effects.get(grid)?.()}
   else rise(summary.nextElementSibling,35,8,310)
  }
 })
}
// Use the actual thumbnail as origin. Swiping and the keyboard share the same controls.
let previous=null,swipe=null,photoOpener=null
function fromTile(tile){
 const r=tile.getBoundingClientRect(),d=dlg.getBoundingClientRect()
 return 'translate('+(r.x+r.width/2-d.x-d.width/2)+'px,'+(r.y+r.height/2-d.y-d.height/2)+'px) scale('+Math.max(.12,Math.min(.92,r.width/d.width))+')'
}
function open8(tile,wasOpen){
 if(!wasOpen)photoOpener=tile
 if(reduced.matches)return
 const picture=qImg(dlg)
 if(!wasOpen)run(dlg,[{transform:fromTile(tile),opacity:.2},{transform:'none',opacity:1}],495)
 else if(tile!==previous){
  const way=tiles.indexOf(tile)<tiles.indexOf(previous)?-1:1
  active.get(picture)?.cancel()
  active.set(picture,run(picture,[{translate:way*10+'% 0',opacity:.34,scale:'.98'},{translate:'0 0',opacity:1,scale:'1'}],355))
 }
 previous=tile
}
dlg.addEventListener('touchstart',e=>{swipe=e.touches.length===1?e.touches[0]:null},{passive:true})
dlg.addEventListener('touchend',e=>{
 if(!swipe||!tiles.length)return
 const end=e.changedTouches[0],x=end.clientX-swipe.clientX,y=end.clientY-swipe.clientY
 if(Math.abs(x)>48&&Math.abs(x)>Math.abs(y)*1.6)openPhoto(tiles[(current+(x<0?1:-1)+tiles.length)%tiles.length])
 swipe=null
},{passive:true})
dlg.addEventListener('close',()=>{
 if(dlg.open)return
 photoOpener?.focus({preventScroll:true});photoOpener=null;previous=null;
 for(const a of dlg.getAnimations({subtree:true}))if(live.has(a))a.cancel()})
document.addEventListener('click',e=>{
 const item=e.target.closest('main [data-task],main [data-filter],main #swap,main .go')
 if(!item||reduced.matches)return
 run(item,[{scale:'.96'},{scale:'1'}],225)
 if(item.hasAttribute('data-filter'))all('[data-cat]:not([hidden]),[data-green]:not([hidden])').forEach((el,i)=>rise(el,i*55,10,310))
 if(item.hasAttribute('data-task'))run(item.parentElement.querySelector('.pill'),[{scale:'.85'},{scale:'1.08'},{scale:'1'}],285)
})
new MutationObserver(list=>{
 for(const add of list){
  if(add.target.matches('output:not([hidden]),.chosen'))rise(add.target,0,7,220)
  for(const n of add.addedNodes)if(n.nodeType===1&&n.matches('.issue'))rise(n,0,5,190)
 }
}).observe(document.body,{childList:true,subtree:true})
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
