// Loaded only for a past event or a published story. Photos come from that
// event's public gallery, never from the viewer's session or comment images.
const number = n => String(n).padStart(2,'0')
const reduce = matchMedia('(prefers-reduced-motion: reduce)')
const icons = {
  share:'M12 15V3m-5 5 5-5 5 5M5 11H3v10h18V11h-2',
  fit:'M3 9V3h6m6 0h6v6m0 6v6h-6m-6 0H3v-6M6 8h12v8H6Z',
  expand:'M9 4H4v5m11-5h5v5m0 6v5h-5M9 20H4v-5',
  copy:'M9 9h11v12H9zM5 15H3V3h11v2',
  save:'M12 3v12m-5-5 5 5 5-5M4 16v5h16v-5',
}
function icon(node,name){
  node.insertAdjacentHTML('afterbegin','<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true"><path d="'+icons[name]+'"/></svg>')
}

export function filmstrip({parent,photos,name,ui,open,share,find}) {
  const {button,item,add,t,notify}=ui
  const panel=item(parent,'film')
  const lookup=button(panel,'find',t('Tìm ảnh của bạn','Find your photo'),find,'photo')
  lookup.setAttribute('aria-haspopup','dialog')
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
  return ['/hanh-trinh/','/en/journey/'].includes(path)||/^\/(?:su-kien|en\/events|hanh-trinh|en\/journey)\/[a-z0-9-]+\/$/.test(path)
    ? 'https://holarise.org'+path : ''
}
function thumbnail(parent,photo,index,add){
  const img=add(parent,'img')
  img.alt=''
  img.decoding='async'
  if(index>=12)img.loading='lazy'
  img.src=photo.url
  img.style.filter=photo.filter||''
  return img
}

// One contact sheet for both discovery and replacing a frame in a print.
function choices(ui,grid,album,select,positions=[],slot=0){
  const {button,item,t,add}=ui
  const tiles=item(grid,'choices')
  album.forEach((photo,j)=>{
    const option=button(tiles,'option','',()=>select(j))
    option.ariaLabel=t('Ảnh ','Photo ')+(j+1)
    if(positions.length)option.setAttribute('aria-pressed',String(j===positions[slot]))
    const img=thumbnail(option,photo,j,add)
    img.onerror=()=>{
      option.disabled=true
      img.hidden=true
      option.textContent=t('Ảnh lỗi','Unavailable')
    }
    const position=positions.indexOf(j)
    if(position>=0)add(option,'b',String(position+1))
  })
}
export function finder({ui,photos,record,grid}){
  const {modal,item,t}=ui
  const album=photos.slice()
  grid??=modal(t('Tìm ảnh của bạn','Find your photo'),'ev-chooser ev-finder')
  item(grid,'collection',record.title+'  ·  '+album.length+t(' ảnh',' photos'))
  item(grid,'hint',t('Chọn một tấm để tạo tin hoặc lưu về máy.','Choose a photo to make a story or save it.'))
  const show=sharing({ui,photos:album,record})
  choices(ui,grid,album,show)
  if(!grid.open)grid.showModal()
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
  if(parent){
    const trigger=button(parent,'outline ev-share',t('Chia sẻ','Share'),()=>show(selected()))
    icon(trigger,'share')
  }
  function show(start){
    // Freeze the list for this session even if the public gallery finishes loading later.
    const album=photos.slice()
    const dlg=modal(album.length?t('Ảnh của bạn','Your photo'):t('Chia sẻ nhật ký','Share this diary'),'ev-sharing')
    const form=item(dlg,'share-body')
    const art=item(form,'proof')
    // Keep a single ordering while switching templates. Only the active
    // frames go to the renderer, and replacing with a used photo swaps slots.
    const order=album.map((_,i)=>(start+i)%album.length)
    const designs=[
      {key:'cinema',title:t('Điện ảnh','Cinema'),frames:1},
      {key:'journal',title:t('Nhật ký','Journal'),frames:2},
      {key:'film',title:t('Thước phim','Filmstrip'),frames:3}
    ]
    let design=designs[0],portrait=true,fit=true,slot=0,revision=0,timer,file,objectUrl
    const print=item(art,'print')
    const preview=add(print,'img')
    preview.alt=record.title
    const error=item(art,'error')
    error.hidden=true
    const zoom=button(art,'zoom','',()=>{
      if(!file)return
      const large=modal(record.title,'ev-enlarged')
      const image=add(large,'img')
      image.src=objectUrl
      image.alt=record.title
      large.showModal()
    })
    icon(zoom,'expand')
    const crop=button(art,'crop','',()=>{fit=!fit;render()})
    icon(crop,'fit')
    const cropLabel=add(crop,'span')
    zoom.ariaLabel=t('Xem ảnh lớn','Enlarge preview')
    const tools=item(form,'share-tools')
    const editor=item(tools,'editor')
    const styles=item(editor,'styles')
    styles.setAttribute('role','group')
    styles.ariaLabel=t('Chọn mẫu','Choose a template')
    for(const option of designs){
      const choice=button(styles,'style','',()=>{
        design=option
        slot=0
        render()
      })
      choice.dataset.style=option.key
      const sample=item(choice,'sample','','span')
      sample.ariaHidden='true'
      for(const index of order.slice(0,option.frames))thumbnail(sample,album[index],index,add)
      add(choice,'span',option.title)
    }
    const adjust=item(tools,'adjust','','details')
    item(adjust,'adjust-title',t('Chỉnh ảnh, viết lời nhắn','Edit photo & caption'),'summary')
    const formats=item(adjust,'formats')
    const portraitBtn=button(formats,'format',t('Tin · 9:16','Story · 9:16'),()=>{portrait=true;render()})
    const postBtn=button(formats,'format',t('Bài đăng · 4:5','Post · 4:5'),()=>{portrait=false;render()})
    const label=item(editor,'frame-label',t('Chạm vào ảnh nhỏ để thay ảnh','Tap a thumbnail to change the photo'))
    const picker=item(editor,'picker')
    const previous=button(picker,'round','',()=>replace(order[slot]-1),'prev')
    previous.ariaLabel=t('Ảnh trước','Previous photo')
    const frames=item(picker,'frames')
    const counter=add(picker,'span')
    const next=button(picker,'round','',()=>replace(order[slot]+1),'next')
    next.ariaLabel=t('Ảnh sau','Next photo')
    const slots=order.slice(0,3).map((index,i)=>{
      const frame=button(frames,'slot','',()=>choose(i))
      thumbnail(frame,album[index],index,add)
      return frame
    })
    picker.hidden=label.hidden=album.length<2
    function replace(index){
      const other=order.indexOf((index+order.length)%order.length)
      ;[order[other],order[slot]]=[order[slot],order[other]]
      render()
    }
    function choose(i){
      slot=i
      sync()
      const gallery=modal(t('Chọn ảnh cho khung ','Photo for frame ')+(i+1),'ev-chooser')
      choices(ui,gallery,album,j=>{replace(j);gallery.close()},order.slice(0,design.frames),slot)
      gallery.showModal()
    }
    const customize=item(adjust,'customize')
    const shift=item(adjust,'shift','','label')
    const shiftText=add(shift,'span')
    const slider=add(shift,'input')
    slider.type='range'
    slider.min='0';slider.max='100'
    const positions=new Map()
    const focusKey=(i=slot)=>[design.key,portrait,design.key==='cinema'&&fit,order[i]].join('-')
    slider.oninput=()=>{positions.set(focusKey(),Number(slider.value)/100);render(65)}
    const note=add(customize,'input','','ev-note')
    note.type='text'
    note.maxLength=48
    note.autocomplete='off'
    note.placeholder=t('Viết một dòng kỷ niệm','Write a short memory')
    note.ariaLabel=note.placeholder
    note.oninput=()=>render(220)
    const qrLabel=add(customize,'label')
    const qrCheck=add(qrLabel,'input')
    qrCheck.type='checkbox'
    qrCheck.checked=false
    qrCheck.onchange=()=>render()
    add(qrLabel,'span',t('Mã QR','QR code'))
    const actions=item(tools,'export')
    const save=button(actions,'primary ev-download','',()=>{
      if(!file)return
      const a=add(dlg,'a')
      a.download=file.name;a.href=objectUrl;a.click();a.remove()
    })
    icon(save,'save')
    const saveLabel=add(save,'span')
    const sendImage=button(actions,'primary ev-send-image',t('Chia sẻ ảnh','Share image'),async()=>{
      if(file)await send({files:[file]})
    })
    icon(sendImage,'share')
    save.before(sendImage)
    const links=item(album.length?adjust:tools,'share-links')
    async function copyText(value){
      try{
        await navigator.clipboard.writeText(value)
        manual.hidden=true
        notify(status,t('Đã sao chép','Copied')+' · '+(value===url?t('liên kết','link'):value))
      }catch{
        manual.value=value
        manual.hidden=false;manual.focus();manual.select()
        notify(status,t('Chọn Sao chép để lưu.','Select Copy to save.'))
      }
    }
    const copy=button(links,'outline ev-copy-link',t('Sao chép liên kết','Copy link'),()=>copyText(url))
    icon(copy,'copy')
    const sendLink=button(links,'outline ev-send-link',t('Chia sẻ liên kết','Share link'),()=>send({title:record.title,url}))
    icon(sendLink,'share')
    sendLink.hidden=typeof navigator.share!=='function'
    const handle=window.rise.instagram
    if(album.length&&handle){
      const tag=button(adjust,'tag',t('Sao chép ','Copy ')+handle,()=>copyText(handle))
      icon(tag,'copy')
    }
    const manual=add(tools,'input','','ev-manual')
    manual.readOnly=true;manual.value=url;manual.hidden=true
    manual.ariaLabel=t('Nội dung sao chép','Text to copy')
    const status=add(tools,'output')
    status.setAttribute('aria-live','polite')
    const plain=button(tools,'plain',t('Lưu ảnh thường','Save plain photo'),async()=>{
      const index=order[slot]
      plain.disabled=true
      try{
        const studio=await import('./postcards.js?v='+window.rise.version)
        const photo=await studio.plainPhoto(album[index],record.slug,index)
        if(!dlg.open)return
        const a=add(dlg,'a')
        const src=URL.createObjectURL(photo)
        a.download=photo.name;a.href=src;a.click();a.remove()
        setTimeout(()=>URL.revokeObjectURL(src),30000)
      }catch{notify(status,t('Chưa lưu được ảnh này. Bạn thử lại nhé.','Could not save this photo. Please try again.'))}
      finally{plain.disabled=false}
    })
    icon(plain,'save')
    if(album.length)dlg.querySelector('.ev-tools').append(plain)
    else plain.hidden=adjust.hidden=true
    adjust.addEventListener('toggle',()=>{
      if(adjust.open)adjust.scrollIntoView({block:'nearest'})
    })
    async function send(payload){
      status.textContent=''
      try{await navigator.share(payload)}
      catch(err){
        if(err.name!=='AbortError')notify(status,payload.files?t('Bạn có thể lưu ảnh để đăng thủ công.','Save the image to post it manually.'):t('Bạn có thể sao chép liên kết.','Copy the link instead.'))
      }
    }
    function updateThumb(img,i){
      const current=album[order[i]]
      if(img.getAttribute('src')!==current.url)img.src=current.url
      img.style.filter=current.filter||''
    }
    function sync(){
      for(const btn of styles.children){
        btn.setAttribute('aria-pressed',String(btn.dataset.style===design.key))
        btn.querySelectorAll('img').forEach(updateThumb)
      }
      shiftText.textContent=t('Căn ảnh','Frame')+(design.frames>1?' '+(slot+1):'')
      slider.value=String((positions.get(focusKey())??.5)*100)
      crop.hidden=design.key!=='cinema'
      cropLabel.textContent=fit?t('Phủ kín','Fill'):t('Trọn ảnh','Fit')
      crop.ariaLabel=fit?t('Phủ kín khung','Fill the frame'):t('Giữ trọn ảnh','Fit entire photo')
      saveLabel.textContent=portrait?t('Lưu tin','Save story'):t('Lưu bài đăng','Save post')
      print.dataset.size=portrait?'story':'post'
      portraitBtn.setAttribute('aria-pressed',String(portrait))
      postBtn.setAttribute('aria-pressed',String(!portrait))
      counter.textContent=number(order[slot]+1)+' / '+number(order.length)
      slots.forEach((frame,i)=>{
        frame.hidden=i>=design.frames
        frame.setAttribute('aria-pressed',String(i===slot))
        frame.ariaLabel=t('Đổi ảnh khung ','Change photo in frame ')+(i+1)
        frame.dataset.photoIndex=order[i]
        updateThumb(frame.querySelector('img'),i)
      })
    }
    function render(delay=0){
      const current=++revision
      clearTimeout(timer)
      status.textContent=''
      sync()
      file=null
      zoom.disabled=save.disabled=sendImage.disabled=true
      error.hidden=true
      preview.hidden=false
      art.setAttribute('aria-busy','true')
      timer=setTimeout(()=>generate(current),delay)
    }
    async function generate(current){
      try{
        const [module,qr]=await Promise.all([
          import('./postcards.js?v='+window.rise.version),
          qrCheck.checked?diaryCode():null
        ])
        if(current!==revision)return
        if(qrCheck.checked&&!qr){
          qrCheck.checked=false
          notify(status,t('Không tạo được mã QR. Bạn có thể sao chép liên kết.','QR code unavailable. You can copy the link.'))
        }
        const picked=order.slice(0,design.frames).map((index,i)=>({...album[index],focus:positions.get(focusKey(i))}))
        const result=await module.postcard(picked,record,portrait,design.key,note.value.trim(),qr,fit)
        if(current!==revision)return
        const url=URL.createObjectURL(result)
        const nextPreview=new Image()
        nextPreview.src=url
        try{await nextPreview.decode()}catch(err){URL.revokeObjectURL(url);throw err}
        if(current!==revision){URL.revokeObjectURL(url);return}
        const first=!objectUrl
        if(objectUrl)URL.revokeObjectURL(objectUrl)
        file=result
        objectUrl=url
        preview.src=url
        preview.alt=record.title+' · '+design.title
        if(first)print.classList.add('is-developed')
        zoom.disabled=save.disabled=false
        try{sendImage.hidden=!navigator.share||!navigator.canShare?.({files:[file]})}
        catch{sendImage.hidden=true}
        sendImage.disabled=false
      }catch{
        if(current!==revision)return
        preview.hidden=crop.hidden=true
        error.hidden=false
        notify(error,t('Chưa tạo được ảnh. Bạn có thể chọn ảnh khác hoặc chia sẻ liên kết.','Unable to create this card. Choose another photo or share the link.'))
      }finally{if(current===revision)art.removeAttribute('aria-busy')}
    }
    sendImage.hidden=!album.length||!navigator.share||!navigator.canShare
    if(album.length)render()
    else {
      art.hidden=editor.hidden=actions.hidden=true
      form.classList.add('links-only')
      tools.prepend(item(tools,'label',record.title))
    }
    dlg.addEventListener('close',()=>{
      revision++
      clearTimeout(timer)
      if(objectUrl)URL.revokeObjectURL(objectUrl)
    },{once:true})
    dlg.showModal()
  }
  return show
}
