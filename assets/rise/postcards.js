// Render the same JPEG for preview, save and Web Share. No server-side photo processing.
const cream='#fff3da',green='#103d32',orange='#f57c34'
const fonts=new Map()
function loadFont(key){
  if(!fonts.has(key)){
    const face=new FontFace('Card-'+key,'url("/assets/rise/card-'+key+'.woff2?v='+window.rise.version+'")')
    fonts.set(key,face.load().then(f=>document.fonts.add(f)).catch(()=>fonts.delete(key)))
  }
  return fonts.get(key)
}
async function image(url){
  const img=new Image()
  img.src=url
  await img.decode()
  return img
}

function rect(c,fill,x,y,w,h){
  c.fillStyle=fill
  c.fillRect(x,y,w,h)
}
function stroke(c,path,color,width){
  c.strokeStyle=color
  c.lineWidth=width
  c.lineCap='round'
  c.lineJoin='round'
  c.stroke(new Path2D(path))
}
function place(c,x,y,angle,draw){
  c.save()
  c.translate(x,y)
  c.rotate(angle)
  draw()
  c.restore()
}
function picture(c,{img,filter,focus=.5},x,y,width,height){
  const scale=Math.max(width/img.naturalWidth,height/img.naturalHeight)
  const w=width/scale,h=height/scale
  c.save()
  if(filter)c.filter=filter
  c.drawImage(img,(img.naturalWidth-w)*focus,(img.naturalHeight-h)*focus,w,h,x,y,width,height)
  c.restore()
}

// Small repeatable paper grain, drawn behind the prints only.
let texture
function paper(c,color,amount=.095){
  if(color)rect(c,color,0,0,1080,c.canvas.height)
  if(!texture){
    texture=document.createElement('canvas')
    texture.width=texture.height=256
    const ctx=texture.getContext('2d'),pixels=ctx.createImageData(256,256)
    let seed=394
    for(let i=0;i<pixels.data.length;i+=4){
      seed=(Math.imul(1664525,seed)+1013904223)>>>0
      pixels.data.fill(seed>>>24,i,i+3)
      pixels.data[i+3]=255
    }
    ctx.putImageData(pixels,0,0)
  }
  c.save()
  c.globalAlpha=amount
  rect(c,c.createPattern(texture,'repeat'),0,0,1080,c.canvas.height)
  c.restore()
}
function sun(c,x,y,r,color){
  place(c,x,y,0,()=>{
    c.scale(r/40,r/40)
    c.fillStyle=color
    c.beginPath();c.arc(0,0,40,Math.PI,2*Math.PI);c.fill()
    for(let i=0;i<9;i++)place(c,0,0,Math.PI*i/8,()=>stroke(c,'M-55 0H-72',color,6))
    stroke(c,'M-78 10H78',color,6)
  })
}
function text(c,value,x,y,width,font,color,align='left'){
  c.textAlign=align
  c.fillStyle=color
  c.font=font
  c.fillText(value,x,y,width)
}
function logo(c,img,x,y,w){
  c.drawImage(img,x,y,w,w*img.naturalHeight/img.naturalWidth)
}
function code(c,qr,x,y){
  if(!qr)return
  const unit=Math.floor(162/qr.size)
  const size=qr.size*unit
  const startX=Math.round(x-size/2),startY=Math.round(y-size/2)
  rect(c,'#fffdf6',startX-unit*4,startY-unit*4,size+unit*8,size+unit*8)
  qr.modules.forEach((row,r)=>row.forEach((dark,col)=>{
    if(dark)rect(c,green,startX+col*unit,startY+r*unit,unit,unit)
  }))
}
function headline(c,title,width,max,limit,cinema=false){
  // The same greedy wrap is used at both sizes. Try progressively smaller
  // lettering for long titles before truncating to the available space.
  let lines,size
  const font=(s,last)=>s+'px '+(cinema?(last?'Card-italic, Georgia':'Card-title, Georgia'):'Card-ink, cursive')
  for(size=max;size>=44;size-=4){
    c.font=font(size,false)
    lines=['']
    for(const word of title.trim().split(/\s+/)){
      const candidate=(lines.at(-1)+' '+word).trim()
      if(lines.at(-1)&&c.measureText(candidate).width>width)lines.push(word)
      else lines[lines.length-1]=candidate
    }
    if(lines.length<=limit&&size*(1+(lines.length-1)*1.14)<=(cinema?475:195))break
  }
  if(lines.length>limit){
    lines.length=limit
    lines[limit-1]+='…'
  }
  // Balance both lines by measured width, including the italic last line.
  if((lines.length===2&&!lines[1].endsWith('…'))||(cinema&&lines.length===1&&title.length>14)){
    const words=title.trim().split(/\s+/)
    let best=Infinity
    for(let i=1;i<words.length;i++){
      const pair=[words.slice(0,i).join(' '),words.slice(i).join(' ')]
      const widths=pair.map((line,j)=>{
        c.font=font(size,!!j)
        return c.measureText(line).width
      })
      const delta=Math.abs(widths[0]-widths[1])
      if(delta<best&&Math.max(...widths)<=width){lines=pair;best=delta}
    }
  }
  return {lines,size,font}
}

function caption(c,{record,qr,note,brand,footer},dark){
  const center=qr?425:540,w=qr?735:960
  const ink=dark?cream:'#312d25'
  const {size,lines,font}=headline(c,note||record.title,w,100,2)
  const baseline=footer-205
  place(c,center,baseline,-.032,()=>{
    lines.forEach((line,i)=>text(c,line,0,(i-lines.length+1)*size*1.09,w,font(size),ink,'center'))
    const end=Math.min(w*.45,c.measureText(lines.at(-1)).width/2)
    place(c,end-205,24,0,()=>stroke(c,'M0 13 Q110 -9 225 3 Q197 5 165 10',dark?orange:'#d56230',7))
  })
  const sub=note?record.title:placeName(record)
  if(sub)text(c,sub,center,footer-123,w,(note?'600 32px':'500 28px')+' "Be Vietnam Pro", sans-serif',ink,'center')
  logo(c,brand,center-108,footer-83,216)
}
function strip(c,model){
  const {photos,record,footer}=model
  paper(c,'#072f24')
  const top=c.canvas.height===1920?238:140
  text(c,record.date,53,top-45,740,'600 39px "Be Vietnam Pro", sans-serif',cream)
  mark(c,record,963,top-55,38,'#ffb972')
  const gap=16,bottom=footer-393
  const frame=(bottom-top-gap*(photos.length-1))/photos.length
  photos.forEach((p,i)=>{
    const y=Math.round(top+i*(frame+gap))
    picture(c,p,65,y,969,Math.round(frame))
    text(c,'0'+(i+1),32,y+49,40,'bold 29px monospace',cream,'center')
  })
  caption(c,model,true)
}

function tape(c,start){
  place(c,446,start-17,-.22,()=>{
    const path=new Path2D()
    path.moveTo(-188,-45);path.lineTo(190,-45)
    for(let i=0;i<18;i++)path.lineTo(190-(i%3)*5,-45+i*5)
    path.lineTo(-190,45)
    for(let i=0;i<18;i++)path.lineTo(-190+(i%4)*3,45-i*5)
    c.fillStyle='rgba(232,150,42,.68)'
    c.fill(path)
    c.clip(path)
    c.globalAlpha=.24
    rect(c,c.createPattern(texture,'repeat'),-195,-45,390,90)
    stroke(c,'M-156 22L40 -27 M-60 46 L120 -1','#fff4',2)
  })
}
function stamp(c,y,record){
  place(c,883,y,-.2,()=>{
    c.fillStyle='rgba(250,240,216,.83)'
    c.beginPath();c.arc(0,0,113,0,Math.PI*2);c.fill()
    c.globalAlpha=.93
    for(const r of [113,102]){
      c.beginPath();c.arc(0,0,r,0,Math.PI*2)
      c.strokeStyle=green;c.lineWidth=r===113?5:2;c.stroke()
    }
    mark(c,record,0,-43,38,green)
    text(c,record.date.replaceAll('/','.'),0,22,178,'bold 33px monospace',green,'center')
    stroke(c,'M-91 36H91',green,3)
    text(c,'H O L A R I S E',0,67,134,'bold 23px sans-serif',green,'center')
  })
}
function journal(c,model){
  const {photos,record,footer}=model
  paper(c,'#f2e4cb')
  const start=c.canvas.height===1920?165:87,end=footer-412,overlap=38
  const height=(end-start+overlap*(photos.length-1))/photos.length
  photos.forEach((p,i)=>{
    const y=start+height/2+i*(height-overlap)
    place(c,i?550:530,y,i ? .064 : -.071,()=>{
      c.save()
      c.shadowColor='#28180c59';c.shadowBlur=25;c.shadowOffsetY=13
      rect(c,'#fffaf0',-459,-height/2,918,height)
      c.restore()
      picture(c,p,-435,-height/2+25,870,height-87)
    })
  })
  tape(c,start)
  if(photos.length>1){
    const y=(start+end)/2-25
    c.save()
    c.shadowColor='#28180ccc';c.shadowBlur=6
    mark(c,record,881,y,66,'#ffd27e')
    c.restore()
  }
  stamp(c,end-48,record)
  caption(c,model,false)
}

// A small hand-drawn signature belongs to the series, not to a single event.
function mark(c,record,x,y,r,color){
  place(c,x,y,-.1,()=>{
    c.scale(r/48,r/48)
    if(/holaconnect/i.test(record.pillar)){
      stroke(c,'M-78 20L-29 -19L-4 3L28 -32L75 17 M-65 30Q-11 13 58 29',color,5)
      sun(c,-6,-21,10,color)
    }else if(/holagreen/i.test(record.pillar)){
      stroke(c,'M-41 37Q-19 -3 24 -19 M-31 19Q-52 -25 45 -40Q58 35 -22 26 M-3 -4L-8 -19',color,6)
    }else if(/holaheart/i.test(record.pillar)){
      stroke(c,'M4 30C-89 -26 -14 -62 0 -13C30 -68 78 -18 -3 37L-13 45',color,6)
    }else sun(c,0,4,30,color)
  })
}

// Bleed a very small colour sample into the margins. No blur filter or extra
// full-size bitmap is needed on mobile browsers, including iOS WebViews.
function fullPhoto(c,photo,h,record){
  const {img,filter}=photo
  const wash=document.createElement('canvas')
  wash.width=5;wash.height=8
  wash.getContext('2d').drawImage(img,0,0,5,8)
  c.drawImage(wash,0,0,1080,h)
  rect(c,'#071e2180',0,0,1080,h)
  // Only decorate the exposed margins of a landscape photo. A portrait
  // covers these marks, so no painted lines can ever cross a face.
  paper(c,null,.066)
  c.save()
  c.globalAlpha=.28
  const tone='#ffdb9a'
  if(/holaconnect/i.test(record.pillar)){
    for(let i=0;i<12;i++){
      place(c,-90+i*15,-i*18,.12,()=>{
        stroke(c,'M-150 164C180 99 136 308 330 242S480 24 730 44S927 -75 1100 -54',tone,1.9)
      })
    }
  }else if(/holagreen/i.test(record.pillar)){
    for(let i=0;i<9;i++)place(c,0,45*i,-.21,()=>stroke(c,'M-50 -170Q74 160 477 134Q340 224 200 219',tone,2))
  }else if(/holaheart/i.test(record.pillar)){
    stroke(c,'M-48 124C226 -109 295 74 478 136S653 65 588 74C551 81 545 121 557 151C516 37 454 97 473 143C513 237 805 228 1139 -68',tone,4)
    stroke(c,'M-31 154Q99 7 288 59',tone,2)
  }
  c.restore()
  const scale=Math.min(1080/img.naturalWidth,h/img.naturalHeight)
  const w=img.naturalWidth*scale,ph=img.naturalHeight*scale
  c.save()
  if(filter)c.filter=filter
  // Move within the margins, keeping the entire photo on the canvas.
  const offset=(photo.focus??.5)-.5
  c.drawImage(img,(1080-w)*(.5+offset),(h-ph)*(.42+offset*.32),w,ph)
  c.restore()
}
function placeName(record){
  return record.location?.split(/\s+[(–]/)[0].trim()
}
function cinema(c,{photos,record,note,brand,qr,fit}){
  const h=c.canvas.height,story=h===1920
  if(fit)fullPhoto(c,photos[0],h,record)
  else picture(c,photos[0],0,0,1080,h)
  const shade=c.createLinearGradient(0,0,0,h)
  for(const [y,col] of [[0,'#06181791'],[.32,'#06181700'],[.54,'#05151300'],[.79,'#071b19bc'],[1,'#071b19df']])shade.addColorStop(y,col)
  rect(c,shade,0,0,1080,h)
  const accent=/holagreen/i.test(record.pillar)?'#cef093':/holaconnect/i.test(record.pillar)?'#ffce74':'#ffad77'
  const top=story?290:98
  const bottom=story?1550:1226
  const center=qr?438:540,width=qr?734:944
  const title=note||record.title
  const {lines,size,font}=headline(c,title,width,story?86:74,2,true)
  c.save()
  c.shadowColor='#03151499';c.shadowBlur=12
  logo(c,brand,67,top-34,198)
  text(c,record.date.replaceAll('/','.'),1013,top,736,'600 31px "Be Vietnam Pro", sans-serif',cream,'right')
  const y=bottom-66-(lines.length-1)*size*1.12
  mark(c,record,center,y-size-48,story?40:29,accent)
  lines.forEach((line,i)=>text(c,line,center,y+i*size*1.12,width,font(size,i===lines.length-1),cream,'center'))
  const detail=note?record.title:placeName(record)
  if(detail&&!title.toLowerCase().includes(detail.toLowerCase())){
    text(c,detail,center,bottom,width,'500 29px "Be Vietnam Pro", sans-serif',cream,'center')
  }
  c.restore()
}

// A clean, metadata-free copy of the public rendition. Never request the private original.
export async function plainPhoto(photo,slug,index){
  const img=await image(photo.url)
  const canvas=document.createElement('canvas')
  canvas.width=img.naturalWidth;canvas.height=img.naturalHeight
  try{
    const c=canvas.getContext('2d')
    if(photo.filter)c.filter=photo.filter
    c.drawImage(img,0,0)
    const blob=await new Promise(resolve=>canvas.toBlob(resolve,'image/jpeg',.96))
    if(!blob)throw Error()
    return new File([blob],'HolaRise-'+slug+'-'+(index+1)+'.jpg',{type:'image/jpeg'})
  }finally{canvas.width=canvas.height=0}
}

export async function postcard(photos,record,portrait,style,note,qr,fit=true){
  const film=style==='film',cover=style==='cinema'
  const [brand,frames]=await Promise.all([
    image('/assets/images/logo-'+(style==='journal'?'dark':'light')+'.svg'),
    Promise.all(photos.map(async p=>({img:await image(p.url),filter:p.filter,focus:p.focus}))),
    ...(cover?['title','italic']:['ink']).map(loadFont),document.fonts.ready
  ])
  const canvas=document.createElement('canvas')
  canvas.width=1080
  canvas.height=portrait?1920:1350
  const ctx=canvas.getContext('2d')
  try{
    ctx.imageSmoothingQuality='high'
    const draw=film?strip:cover?cinema:journal
    // Keep the QR and its quiet zone above the bottom 400 px of a Story.
    // Reserve room for the story chrome even when no code is requested.
    const footer=canvas.height-(portrait?(qr?278:242):0)
    draw(ctx,{photos:frames,record,note,brand,qr,footer,fit})
    const qrOffset=portrait?515:(cover?198:190)
    code(ctx,qr,927,canvas.height-qrOffset)
    const blob=await new Promise(resolve=>canvas.toBlob(resolve,'image/jpeg',.94))
    if(!blob)throw Error()
    return new File([blob],'HolaRise-'+record.slug+'-'+style+'-1080x'+canvas.height+'.jpg',{type:blob.type})
  }finally{
    canvas.width=canvas.height=0
  }
}
