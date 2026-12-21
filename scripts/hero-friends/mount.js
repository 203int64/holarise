// The scene coordinates describe the original 109 px headline, not the viewport.
// Limit the backing store to the action in each film, even on high-DPI displays.
const areas = [
  [718,157,450,180], [298,12,396,207], [35,0,1010,365], [69,12,661,245],
  [437,67,804,300], [77,6,1020,350], [493,35,803,364]
];
const progress = (t, start, end) => {
  const k = Math.min(1, Math.max(0, (t-start)/(end-start)));
  return k*k*(3-2*k);
};

// The soft-navigation cache can contain a serialized (inert) copy of the canvas.
// Only an active controller counts as a mount, never cached markup alone.
const active = new WeakSet();
export async function mount(hero, signal) {
  const title = hero.querySelector('h1');
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const valid = () => hero.isConnected && !signal?.aborted && !active.has(hero);
  if (!title || !valid() || !window.ResizeObserver || !window.IntersectionObserver || !window.Path2D) return;
  hero.querySelector('.hero-friends')?.remove();
  // Rise animates the words on entry. Measure only once they have settled.
  await Promise.all([document.fonts?.ready, ...(title.getAnimations?.({subtree:true}) || [])
    .filter(a => Number.isFinite(a.effect?.getComputedTiming().endTime))
    .map(a => a.finished.catch(()=>{}))]);
  if (!valid()) return;
  const canvas = document.createElement('canvas'), ctx = canvas.getContext('2d');
  if (!ctx) return;
  // Both builds use the same localized labels. Rise keeps the source in its CMS template.
  const existing = hero.querySelector('.hero-controls');
  const controls = existing || document.querySelector('#cms-source')?.content.querySelector('.hero-controls')?.cloneNode(true);
  if (!controls) return;
  const pause = controls.querySelector('[data-pause]'), next = controls.querySelector('[data-next]');
  active.add(hero);
  controls.hidden=true;
  controls.classList.remove('paused');
  pause.setAttribute('aria-label',pause.dataset.pause);
  const layer = document.createElement('div');
  layer.className = 'hero-friends';
  layer.setAttribute('aria-hidden','true');
  layer.append(canvas);
  if (!existing) hero.append(controls);
  hero.append(layer);
  const english = document.documentElement.lang === 'en';
  const {stories,ticker,cameraFor} = createAnimation(ctx,english);
  const key = 'holarise-hero-next';
  let scene = 0, time = 0, visible = false, paused = false, ready = false;
  let bounds, shiftX = 0, shiftY = 0, zoom = 1, disposed = false;
  try {
    const index = Number(localStorage.getItem(key));
    if (Number.isInteger(index) && index>=0 && index<stories.length) scene=index;
  } catch {}

  const run = ticker(dt => {
    time += dt;
    if (time >= stories[scene][0]) select(scene+1);
    else draw();
  });

  function draw() {
    if (!bounds) return;
    const [duration,render] = stories[scene], [x,y,w,h] = bounds;
    ctx.clearRect(x,y,w,h);
    ctx.save();
    // For cross-line jumps, slide the coordinate origin while the actors are airborne.
    // English has no empty area above the place name on a wrapped heading.
    if (scene === 5) {
      ctx.translate(shiftX*progress(time,8.5,14.6),english ? (time>=10.15?-122:0) : shiftY*progress(time,8.74,10.15));
    } else if (scene === 2) {
      const flight = progress(time,5.35,7.95);
      ctx.translate(shiftX*flight,shiftY*flight);
    }
    // The same optical size is kept throughout the film. Pin the magnification
    // to the walking surface so the larger phone silhouettes still land on type.
    if (zoom>1) {
      const [x,y] = cameraFor(scene,time);
      const foot = scene===5 ? y+48 : scene===2 ? 190+104*progress(time,5.1,8) :
        scene===1 || scene===3 ? 193 : 315;
      ctx.translate(x,foot);
      ctx.scale(zoom,zoom);
      ctx.translate(-x,-foot);
    }
    render(time);
    ctx.restore();
    const edge = Math.min(time,duration-time);
    if (edge<.24) {
      ctx.save();
      ctx.globalCompositeOperation='destination-in';
      ctx.fillStyle='rgba(0,0,0,'+progress(edge,0,.24)+')';
      ctx.fillRect(x,y,w,h);
      ctx.restore();
    }
  }

  function layout() {
    if (!ready || disposed || reduced.matches) return;
    const rect = title.getBoundingClientRect(), parent = layer.getBoundingClientRect();
    const style = getComputedStyle(title), unit = parseFloat(style.fontSize)/109;
    const leading = parseFloat(style.lineHeight)/unit;
    const place = title.querySelector('svg')?.parentElement.getBoundingClientRect();
    // The entry transform on .piece restarts if reduced motion is switched off.
    // Its visual rectangle moves, but the offsets in the text layout are stable.
    const words = [...title.querySelectorAll(':scope > span')];
    const firstLine = words.filter(word => word.offsetTop===words[0].offsetTop);
    if (!firstLine.length || !place || !unit) {
      bounds=null;
      return;
    }
    zoom=1+.21*(1-progress(unit,.34,.52));
    const left = rect.left-parent.left;
    const start = firstLine[0].offsetLeft;
    const end = firstLine[firstLine.length-1];
    const firstWidth = (end.offsetLeft+end.offsetWidth-start)/unit;
    const word = firstLine[1]||firstLine[0];
    const middle = 115+(word.offsetLeft+.45*word.offsetWidth-start)/unit;
    // Use the actual word edges after font loading, zoom, rotation or a line wrap.
    const top = rect.top-parent.top+(leading-123)*.5*unit;
    const first = firstWidth-538;
    const last = (place.right-rect.left)/unit-953;
    const rowGap = (place.top-rect.top)/unit-123;
    let dx=0,dy=0;
    bounds=areas[scene];
    if (scene===2 || scene===5) {
      shiftX = english ? (scene===2 ? firstWidth-760 : firstWidth-942) : last;
      shiftY = english ? -101 : rowGap;
      if (english) bounds=[29,-42,960,302];
    } else if (scene===1 || scene===3) {
      dx = english ? firstWidth*.60-454 : first;
    } else {
      dx = english ? middle-1009 : last;
      dy = english ? -122 : rowGap;
    }
    if (zoom>1) {
      const [x,y,w,h] = bounds;
      bounds=[x-15,y-40,w+30,h+51];
    }
    const [x,y,w,h] = bounds;
    // Keep small faces crisp on phones, and cap raster work on large Retina screens.
    const density = Math.min(devicePixelRatio||1, unit<.55?3:2, Math.sqrt(1000000/(w*h))/unit);
    const width = Math.ceil(w*unit*density), height = Math.ceil(h*unit*density);
    if (canvas.width!==width) canvas.width=width;
    if (canvas.height!==height) canvas.height=height;
    Object.assign(canvas.style,{left:left+(x-115+dx)*unit+'px',top:top+(y-150+dy)*unit+'px',
      width:w*unit+'px',height:h*unit+'px'});
    ctx.setTransform(width/w,0,0,height/h,-x*width/w,-y*height/h);
    ctx.lineCap = ctx.lineJoin = 'round';
    draw();
  }

  function select(index) {
    scene = index % stories.length;
    time = paused ? .36 : 0;
    layout();
    try { localStorage.setItem(key,String((scene+1)%stories.length)); } catch {}
  }
  function sync() {
    if (disposed) return;
    controls.hidden = layer.hidden = reduced.matches;
    if (visible && !reduced.matches && !document.hidden && !ready) {
      ready = true;
      select(scene);
    }
    run(ready && visible && !reduced.matches && !document.hidden && !paused);
  }
  function toggle() {
    paused = !paused;
    controls.classList.toggle('paused',paused);
    pause.setAttribute('aria-label',paused?pause.dataset.play:pause.dataset.pause);
    if (paused && time<.24) { time=.24; draw(); }
    sync();
  }
  const advance = () => { if (ready) select(scene+1); };
  const preferenceChanged = () => {
    sync();
    if (!reduced.matches) layout();
  };
  const viewport = new IntersectionObserver(entries=>{
    visible=entries[entries.length-1].isIntersecting;
    sync();
  });
  const resize = new ResizeObserver(layout);
  function dispose() {
    disposed=true;
    active.delete(hero);
    run(false);
    viewport.disconnect();
    resize.disconnect();
    document.removeEventListener('visibilitychange',sync);
    document.fonts?.removeEventListener('loadingdone',layout);
    reduced.removeEventListener('change',preferenceChanged);
    pause.removeEventListener('click',toggle);
    next.removeEventListener('click',advance);
    layer.remove();
    if (!existing) controls.remove();
    else controls.hidden=true;
  }
  signal?.addEventListener('abort',dispose,{once:true});
  pause.addEventListener('click',toggle);
  next.addEventListener('click',advance);
  reduced.addEventListener('change',preferenceChanged);
  document.addEventListener('visibilitychange',sync);
  document.fonts?.addEventListener('loadingdone',layout);
  resize.observe(hero);
  resize.observe(title);
  viewport.observe(title);
}
