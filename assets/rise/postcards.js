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
function picture(c,{img,filter},x,y,width,height){
  const scale=Math.max(width/img.naturalWidth,height/img.naturalHeight)
  const w=width/scale,h=height/scale
  c.save()
  if(filter)c.filter=filter
  const focus=width/height>2.2 ? .27 : .4
  c.drawImage(img,(img.naturalWidth-w)/2,(img.naturalHeight-h)*focus,w,h,x,y,width,height)
  c.restore()
}

// Small repeatable paper grain, drawn behind the prints only.
let texture
function paper(c,color){
  rect(c,color,0,0,1080,c.canvas.height)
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
  c.globalAlpha=.095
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
  if(cinema&&lines.length===1&&title.includes(' ')){
    const words=title.split(' '),mid=Math.ceil(words.length/2)
    lines=[words.slice(0,mid).join(' '),words.slice(mid).join(' ')]
  }
  return {lines,size,font}
}

function caption(c,{record,qr,note,brand,footer},dark){
  const center=qr?425:540,w=qr?735:960
  const ink=dark?cream:'#312d25'
  const {size,lines,font}=headline(c,record.title,w,132,2)
  const baseline=footer-218
  place(c,center,baseline,-.032,()=>{
    lines.forEach((line,i)=>text(c,line,0,(i-lines.length+1)*size*1.09,w,font(size),ink,'center'))
    const end=Math.min(w*.45,c.measureText(lines.at(-1)).width/2)
    place(c,end-205,24,0,()=>stroke(c,'M0 13 Q110 -9 225 3 Q197 5 165 10',dark?orange:'#d56230',7))
  })
  const sub=note||record.location
  if(sub)text(c,sub,center,footer-123,w,(note?'600 32px':'500 28px')+' "Be Vietnam Pro", sans-serif',ink,'center')
  logo(c,brand,center-108,footer-83,216)
}
function strip(c,model){
  const {photos,record,footer}=model
  paper(c,'#072f24')
  text(c,record.date,53,88,740,'600 39px "Be Vietnam Pro", sans-serif',cream)
  sun(c,953,92,36,'#ff9747')
  const gap=19,top=140,bottom=footer-405
  const frame=(bottom-top-gap*(photos.length-1))/photos.length
  photos.forEach((p,i)=>{
    const y=Math.round(top+i*(frame+gap))
    picture(c,p,65,y,969,Math.round(frame))
    text(c,'0'+(i+1),32,y+49,40,'bold 29px monospace',cream,'center')
  })
  caption(c,model,true)
}

function tape(c){
  place(c,446,62,-.22,()=>{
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
function stamp(c,y,date){
  place(c,883,y,-.2,()=>{
    c.fillStyle='rgba(250,240,216,.83)'
    c.beginPath();c.arc(0,0,113,0,Math.PI*2);c.fill()
    c.globalAlpha=.93
    for(const r of [113,102]){
      c.beginPath();c.arc(0,0,r,0,Math.PI*2)
      c.strokeStyle=green;c.lineWidth=r===113?5:2;c.stroke()
    }
    sun(c,0,-26,30,green)
    text(c,date.replaceAll('/','.'),0,22,178,'bold 33px monospace',green,'center')
    stroke(c,'M-91 36H91',green,3)
    text(c,'H O L A R I S E',0,67,134,'bold 23px sans-serif',green,'center')
  })
}
function journal(c,model){
  const {photos,record,footer}=model
  paper(c,'#f2e4cb')
  const start=87,end=footer-445,overlap=38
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
  tape(c)
  if(photos.length>1)place(c,880,(start+end)/2-25,-.18,()=>{
    stroke(c,'M5 62 C-180 -76 -7 -108 0 -15 C65 -122 154 -49 -7 67 L-23 77','#fff1d7',24)
    stroke(c,'M5 62 C-180 -76 -7 -108 0 -15 C65 -122 154 -49 -7 67 L-23 77','#ee6b2b',12)
  })
  stamp(c,end-48,record.date)
  caption(c,model,false)
}

function cinema(c,{photos,record,note,brand,qr,footer}){
  const h=c.canvas.height
  picture(c,photos[0],0,0,1080,h)
  const shade=c.createLinearGradient(0,0,0,h)
  for(const [y,col] of [[0,'#051b19bb'],[.22,'#00161000'],[.4,'#00161000'],[.75,'#062921ad'],[1,'#041c17fa']])shade.addColorStop(y,col)
  rect(c,shade,0,0,1080,h)
  logo(c,brand,59,77,260)
  text(c,record.date,1015,119,600,'600 35px "Be Vietnam Pro", sans-serif',cream,'right')
  const w=qr?740:925
  const {lines,size,font}=headline(c,record.title,740,164,4,true)
  const y=footer-230-(lines.length-1)*size*1.11
  c.save()
  c.shadowColor='#00191299';c.shadowBlur=18
  lines.forEach((line,i)=>text(c,line,60,y+i*size*1.11,w,font(size,i===lines.length-1),cream))
  c.restore()
  place(c,910,footer-425,-.12,()=>{
    stroke(c,'M-120 80Q-68 17 0 0 M-77 65Q-38 20 0 10','#ffaf56',5)
    c.fillStyle='#ffae46'
    c.fill(new Path2D('M0 -48L12 -13L46 -15L19 8L29 44L-2 23L-35 40L-22 6L-50 -18L-14 -14Z'))
  })
  rect(c,'#f49c57',65,footer-164,w-10,3)
  if(note||record.location)text(c,note||record.location,65,footer-95,w-10,'500 32px "Be Vietnam Pro", sans-serif',cream)
}

export async function postcard(photos,record,portrait,style,note,qr){
  const film=style==='film',cover=style==='cinema'
  const [brand,frames]=await Promise.all([
    image('/assets/images/logo-'+(style==='journal'?'dark':'light')+'.svg'),
    Promise.all(photos.map(async p=>({img:await image(p.url),filter:p.filter}))),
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
    // Move the footer too, so the stamp and star stay clear of the code.
    const footer=canvas.height-(portrait&&qr?245:0)
    draw(ctx,{photos:frames,record,note,brand,qr,footer})
    const qrOffset=portrait?515:(cover?198:190)
    code(ctx,qr,927,canvas.height-qrOffset)
    const blob=await new Promise(resolve=>canvas.toBlob(resolve,'image/jpeg',.94))
    if(!blob)throw Error()
    return new File([blob],'HolaRise-'+record.slug+'-'+style+'-1080x'+canvas.height+'.jpg',{type:blob.type})
  }finally{
    canvas.width=canvas.height=0
  }
}
