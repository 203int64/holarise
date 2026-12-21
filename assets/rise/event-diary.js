// Loaded only for a past event or a published story. Photos come from that
// event's public gallery, never from the viewer's session or comment images.
const number = n => String(n).padStart(2,'0')
const reduce = matchMedia('(prefers-reduced-motion: reduce)')
const icons = {
  share:'M12 15V3m-5 5 5-5 5 5M5 11H3v10h18V11h-2',
  expand:'M9 4H4v5m11-5h5v5m0 6v5h-5M9 20H4v-5',
  copy:'M9 9h11v12H9zM5 15H3V3h11v2',
  save:'M12 3v12m-5-5 5 5 5-5M4 16v5h16v-5',
}
function icon(node,name){
  node.insertAdjacentHTML('afterbegin','<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true"><path d="'+icons[name]+'"/></svg>')
}

export function filmstrip({parent,photos,name,ui,open,share}) {
  const {button,item,add,t,notify}=ui
  const panel=item(parent,'film')
  const track=item(panel,'track')
  track.tabIndex=0
  track.setAttribute('role','region')
  track.ariaLabel=t('Ảnh buổi gặp','Gathering photos')+' · '+name
  const bar=item(panel,'film-bar')
  const count=item(bar,'count','','output')
  const meter=item(bar,'meter')
  const fill=add(meter,'i')
  const prev=button(bar,'outline','',()=>move(index-1),'back')
  const next=button(bar,'outline','',()=>move(index+1),'arrow')
  prev.ariaLabel=t('Ảnh trước','Previous photo')
  next.ariaLabel=t('Ảnh sau','Next photo')
  let index=0,scheduled=0,drag,moved=false,destination=null
  const tiles=[]
  function paint(i){
    if(!tiles.length)return
    tiles[index]?.classList.remove('current')
    if(tiles[index])tiles[index].tabIndex=-1
    index=Math.max(0,Math.min(i,tiles.length-1))
    tiles[index].classList.add('current')
    tiles[index].tabIndex=0
    prev.disabled=index===0
    next.disabled=index===tiles.length-1
    prev.hidden=next.hidden=meter.hidden=tiles.length<2
    const x=number(index+1),n=number(tiles.length)
    count.textContent=t(x+' / '+n+' ảnh',x+' / '+n+(tiles.length===1?' photo':' photos'))
    fill.style.width=(index+1)*100/tiles.length+'%'
  }
  function center(i){
    return tiles[i].offsetLeft+(tiles[i].offsetWidth-track.clientWidth)/2
  }
  function move(i,instant=false){
    if(!tiles.length)return
    paint(i)
    // A new button press supersedes any frames still passing under the cursor.
    destination=Math.max(0,Math.min(center(index),track.scrollWidth-track.clientWidth))
    track.scrollTo({left:destination,behavior:instant||reduce.matches?'instant':'smooth'})
  }
  function nearest(){
    if(track.scrollLeft<1||tiles.length<2)return 0
    if(track.scrollWidth-track.clientWidth-track.scrollLeft<1)return tiles.length-1
    return Math.round((track.scrollLeft-center(0))/(tiles[1].offsetLeft-tiles[0].offsetLeft))
  }
  function update(){
    scheduled=0
    if(destination!==null&&Math.abs(track.scrollLeft-destination)>1)return
    destination=null
    const i=nearest()
    if(i!==index)paint(i)
  }
  track.onscroll=()=>{if(!scheduled)scheduled=requestAnimationFrame(update)}
  track.onkeydown=e=>{
    if(!['Home','End','ArrowRight','ArrowLeft'].includes(e.key))return
    e.preventDefault()
    move(e.key==='Home'?0:e.key==='End'?tiles.length-1:index+(e.key==='ArrowRight'?1:-1))
    if(e.target!==track)tiles[index].focus({preventScroll:true})
  }
  // Touch stays native. Capture only mouse drags and suppress the release click.
  track.onwheel=()=>{destination=null}
  track.onpointerdown=e=>{
    destination=null
    moved=false
    if(e.pointerType==='mouse'&&e.button===0)drag={id:e.pointerId,x:e.clientX,left:track.scrollLeft}
  }
  track.onpointermove=e=>{
    if(drag?.id!==e.pointerId||!e.buttons)return
    const dx=drag.x-e.clientX
    if(!moved&&Math.abs(dx)>6){
      moved=true
      track.classList.add('drag')
      track.setPointerCapture(e.pointerId)
    }
    if(moved)track.scrollLeft=drag.left+dx
  }
  track.onpointerup=track.onpointercancel=track.onlostpointercapture=e=>{
    if(drag?.id!==e.pointerId)return
    drag=null
    if(moved){
      const i=nearest()
      track.classList.remove('drag')
      move(i)
    }
  }
  track.addEventListener('click',e=>{
    if(moved&&e.detail){e.preventDefault();e.stopPropagation()}
    moved=false
  },true)
  function refresh(){
    panel.hidden=photos.length===0
    while(tiles.length<photos.length){
      const i=tiles.length
      const photo=photos[i]
      const tile=button(track,'tile','',()=>open(photos,i,name,move,share))
      tile.ariaLabel=t('Phóng to ảnh ','Enlarge photo ')+(i+1)+' · '+name
      if(photo.id)tile.dataset.record=photo.id
      const img=add(tile,'img')
      img.alt=''
      img.draggable=false
      img.loading=i<2?'eager':'lazy'
      img.decoding='async'
      if(photo.filter)img.style.filter=photo.filter
      img.onerror=()=>{
        img.hidden=true
        notify(add(tile,'span'),t('Không tải được ảnh','Photo unavailable'))
      }
      img.src=photo.url
      const label=item(tile,'film-id','','span')
      label.ariaHidden='true'
      add(label,'span','▶ '+number(i+1))
      add(label,'span','HOLARISE　'+number(i+1)+'A')
      icon(item(tile,'expand','','span'),'expand')
      tiles.push(tile)
    }
    paint(index)
  }
  refresh()
  if(window.ResizeObserver){
    const observer=new ResizeObserver(()=>{if(panel.isConnected)move(index,true);else observer.disconnect()})
    observer.observe(track)
  }
  return {refresh,selected:()=>index}
}

// Copy a clean public path even if the visitor arrived via a private link.
function publishedUrl(path){
  return /^\/(?:su-kien|en\/events|hanh-trinh|en\/journey)\/[a-z0-9-]+\/$/.test(path)
    ? 'https://holarise.org'+path : ''
}
function image(src){
  const img=new Image()
  img.src=src
  return img.decode().then(()=>img)
}
function wrap(ctx,text,width,lines){
  const result=['']
  for(const word of text.split(/\s+/)){
    let line=(result.at(-1)+' '+word).trim()
    if(ctx.measureText(line).width>width&&result.at(-1)){
      if(result.length===lines){result[lines-1]+='…';break}
      result.push(word)
    }else result[result.length-1]=line
  }
  return result
}

// Encode once and use the very same bytes for preview, download and OS sharing.
async function postcard(photo,record,portrait,qr){
  const [img,logo]=await Promise.all([image(photo.url),image('/assets/images/logo-dark.svg'),document.fonts.ready])
  const canvas=document.createElement('canvas')
  const w=canvas.width=1080,h=canvas.height=portrait?1920:1350
  const ctx=canvas.getContext('2d')
  const ink='#0a3936',paper='#f9f7f0',film='#071c19',orange='#ffa477'
  const margin=65,header=portrait?215:132
  const height=portrait?1010:722
  const font=(size,weight=600)=>{ctx.font=weight+' '+size+'px "Be Vietnam Pro", sans-serif'}
  const rect=(color,x,y,width,height)=>{ctx.fillStyle=color;ctx.fillRect(x,y,width,height)}
  rect(paper,0,0,w,h)
  ctx.drawImage(logo,margin,header-95,255,255*logo.naturalHeight/logo.naturalWidth)
  ctx.textAlign='right'
  ctx.fillStyle=ink
  font(30)
  ctx.fillText(record.date,w-margin,header-53,610)
  ctx.textAlign='left'
  rect(film,0,header,w,height+108)
  for(let i=0;i<24;i++){
    for(const y of [header+13,header+height+76]){
      ctx.beginPath()
      ctx.fillStyle=paper
      ctx.roundRect(10+45*i,y,25,18,4)
      ctx.fill()
    }
  }
  const width=w-56
  const scale=Math.max(width/img.naturalWidth,height/img.naturalHeight)
  const sw=width/scale,sh=height/scale
  ctx.save()
  if(photo.filter)ctx.filter=photo.filter
  ctx.drawImage(img,(img.naturalWidth-sw)/2,(img.naturalHeight-sh)/2,sw,sh,28,header+43,width,height)
  ctx.restore()
  ctx.font='bold 19px monospace';ctx.fillStyle=orange
  ctx.fillText('▶ '+number(record.index+1)+'    HOLARISE',28,header+height+66)
  const base=header+height+178
  const footer=h-(portrait?195:52)
  const column=w-2*margin-(qr?240:0)
  rect(orange,margin,base-13,56,5)
  ctx.fillStyle='#166448';font(31)
  ctx.fillText(record.pillar,margin+76,base,column-76)
  ctx.fillStyle=ink
  // Keep two lines for the venue, with a clear margin around the diary link.
  let lines,size=portrait?80:68
  for(;;size-=4){
    font(size,700)
    const limit=Math.max(1,Math.floor((footer-base-76)/(1.18*size)))
    lines=wrap(ctx,record.title,column,limit)
    const shortLastLine=lines.length>1&&ctx.measureText(lines.at(-1)).width<column*.32
    if(size<=44||(!lines.at(-1).endsWith('…')&&!(shortLastLine&&size>64)))break
  }
  lines.forEach((line,i)=>ctx.fillText(line,margin,base+size*(1.18+i*1.14),column))
  font(29,500)
  const place=wrap(ctx,record.location||'',700,2)
  place.forEach((line,i)=>ctx.fillText(line,margin,footer-(place.length-1-i)*39,700))
  const cx=w-margin-100
  if(qr){
    const step=Math.floor(202/qr.size)
    const x=Math.round(cx-qr.size*step/2),y=footer-60-qr.size*step
    qr.modules.forEach((row,r)=>row.forEach((dark,c)=>{
      if(dark)rect(ink,x+c*step,y+r*step,step,step)
    }))
  }
  ctx.textAlign='center';font(29,700);ctx.fillText('holarise.org',cx,footer)
  const blob=await new Promise(resolve=>canvas.toBlob(resolve,'image/jpeg',.94))
  if(!blob)throw Error()
  return new File([blob],'HolaRise-'+record.slug+'-'+w+'x'+h+'.jpg',{type:blob.type})
}

export function sharing({parent,ui,photos,record,selected}){
  const {t,modal,button,item,add,notify}=ui
  const url=publishedUrl(record.path)
  if(!url)return
  let code
  // Keep the clean link usable even when an old browser can't load the encoder.
  function diaryCode(){
    return code??=import('./qr.js?v='+window.rise.version).then(m=>m.generateQrMatrix(url)).catch(()=>null)
  }
  const trigger=button(parent,'outline ev-share',t('Chia sẻ','Share'),()=>show(selected()))
  icon(trigger,'share')
  function show(start){
    const dlg=modal(t('Chia sẻ nhật ký','Share this diary'),'ev-sharing')
    const form=item(dlg,'share-body')
    const art=item(form,'proof')
    const preview=add(art,'img')
    preview.alt=record.title
    const error=item(art,'error')
    error.hidden=true
    const tools=add(form,'div','','ev-share-tools')
    const formats=item(tools,'formats')
    const portraitBtn=button(formats,'format',t('Tin · 9:16','Story · 9:16'),()=>render(index,true))
    const postBtn=button(formats,'format',t('Bài đăng · 4:5','Post · 4:5'),()=>render(index,false))
    const picker=item(tools,'picker')
    const previous=button(picker,'round','',()=>render(index-1,portrait),'prev')
    previous.ariaLabel=t('Ảnh trước','Previous photo')
    const counter=add(picker,'span')
    const next=button(picker,'round','',()=>render(index+1,portrait),'next')
    next.ariaLabel=t('Ảnh sau','Next photo')
    const save=button(tools,'primary ev-download',t('Lưu ảnh','Save image'),()=>{
      if(!file)return
      const a=add(dlg,'a')
      a.download=file.name;a.href=objectUrl;a.click();a.remove()
    })
    icon(save,'save')
    const sendImage=button(tools,'primary ev-send-image',t('Chia sẻ ảnh','Share image'),async()=>{
      if(file)await send({files:[file]})
    })
    icon(sendImage,'share')
    save.before(sendImage)
    const hint=item(tools,'share-hint',t('Lưu ảnh để đăng lên mạng xã hội. Bạn có thể dán thêm liên kết nhật ký vào bài đăng.','Save the photo for your post. You can paste the diary link into the caption.'),'p')
    const links=item(tools,'share-links')
    const copy=button(links,'outline ev-copy-link',t('Sao chép liên kết','Copy link'),async()=>{
      try{
        await navigator.clipboard.writeText(url)
        notify(status,t('Đã sao chép liên kết.','Link copied.'))
      }catch{
        manual.hidden=false;manual.focus();manual.select()
        notify(status,t('Chọn Sao chép để lưu liên kết.','Select Copy to copy the link.'))
      }
    })
    icon(copy,'copy')
    const sendLink=button(links,'outline ev-send-link',t('Chia sẻ liên kết','Share link'),()=>send({title:record.title,url}))
    icon(sendLink,'share')
    sendLink.hidden=typeof navigator.share!=='function'
    const manual=add(tools,'input')
    manual.readOnly=true;manual.value=url;manual.hidden=true
    manual.ariaLabel=t('Liên kết nhật ký','Diary link')
    const status=add(tools,'output')
    status.setAttribute('aria-live','polite')
    let revision=0,index=start,portrait=true,file,objectUrl
    async function send(payload){
      status.textContent=''
      try{await navigator.share(payload)}
      catch(err){
        if(err.name!=='AbortError')notify(status,payload.files?t('Bạn có thể lưu ảnh để đăng thủ công.','Save the image to post it manually.'):t('Bạn có thể sao chép liên kết.','Copy the link instead.'))
      }
    }
    async function render(i,tall){
      const current=++revision
      portrait=tall
      index=(i+photos.length)%photos.length
      status.textContent=''
      portraitBtn.setAttribute('aria-pressed',String(tall))
      postBtn.setAttribute('aria-pressed',String(!tall))
      counter.textContent=number(index+1)+' / '+number(photos.length)
      save.disabled=sendImage.disabled=true
      error.hidden=true
      preview.hidden=false
      art.setAttribute('aria-busy','true')
      file=null
      try{
        const qr=await diaryCode()
        if(current!==revision)return
        const result=await postcard(photos[index],{...record,index},tall,qr)
        if(current!==revision)return
        if(objectUrl)URL.revokeObjectURL(objectUrl)
        file=result
        if(qr)hint.textContent=t('Quét mã trên ảnh để đọc nhật ký. Bạn cũng có thể dán liên kết vào bài đăng.','Scan the code on the photo to read the diary, or paste the link into your post.')
        objectUrl=URL.createObjectURL(result)
        preview.src=objectUrl
        save.disabled=false
        try{sendImage.hidden=!navigator.share||!navigator.canShare?.({files:[file]})}
        catch{sendImage.hidden=true}
        sendImage.disabled=false
      }catch{
        if(current!==revision)return
        preview.hidden=true
        error.hidden=false
        notify(error,t('Chưa tạo được ảnh. Bạn có thể chọn ảnh khác hoặc chia sẻ liên kết.','Unable to create this card. Choose another photo or share the link.'))
      }finally{if(current===revision)art.removeAttribute('aria-busy')}
    }
    sendImage.hidden=!photos.length||!navigator.share||!navigator.canShare
    picker.hidden=photos.length<2
    if(photos.length)render(start,true)
    else {
      art.hidden=save.hidden=formats.hidden=hint.hidden=true
      form.classList.add('links-only')
      tools.prepend(item(tools,'label',record.title))
    }
    dlg.addEventListener('close',()=>{
      revision++
      if(objectUrl)URL.revokeObjectURL(objectUrl)
    },{once:true})
    dlg.showModal()
  }
  return show
}
