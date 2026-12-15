import {analyze} from './vision.mjs?v=4'
import {gallery, save} from './gallery.js'

const $=id=>document.getElementById(id)
const video=document.querySelector('video')
const finder=$('finder')
const start=$('start'),snap=$('snap'),level=$('level'),torch=$('torch')
const preview=document.createElement('canvas')
const ctx=preview.getContext('2d',{willReadFrequently:true})
let track,timer,startTimeout,session=0,saving=false,hasAngle=false

$('info').onclick=()=>$('tips').showModal()
$('tips').querySelector('button').onclick=()=>$('tips').close()
$('toggle').onclick=()=>{
  const grid=$('grid')
  grid.hidden=!grid.hidden
  $('toggle').setAttribute('aria-pressed',String(!grid.hidden))
}

function orient({beta,gamma}) {
  if (!Number.isFinite(beta)||!Number.isFinite(gamma)) return
  hasAngle=true
  const rad=Math.PI/180
  const tilt=Math.acos(Math.min(1,Math.max(-1,Math.cos(beta*rad)*Math.cos(gamma*rad))))/rad
  const angle=Math.max(0,90-tilt)
  const rotation=(screen.orientation?.angle??window.orientation??0)*rad
  const pitch=beta*Math.cos(rotation)+gamma*Math.sin(rotation)
  const roll=gamma*Math.cos(rotation)-beta*Math.sin(rotation)
  const limit=n=>Math.max(-32,Math.min(32,n))
  $('grid').style.transform='rotateX('+limit(-pitch)+'deg) rotateY('+limit(roll)+'deg)'
  level.style.setProperty('--roll',limit(roll)+'deg')
  level.style.color=tilt<=1?'var(--lime)':tilt<=8?'#ffda68':'#ff6c67'
  level.querySelector('b').textContent=angle.toFixed(1)+'°'
}
async function sensor() {
  const id=session
  if (hasAngle) return
  const label=level.querySelector('b')
  try {
    if (!window.DeviceOrientationEvent) throw Error()
    if (DeviceOrientationEvent.requestPermission) await DeviceOrientationEvent.requestPermission()
    if (id!==session) return
    window.addEventListener('deviceorientation',orient)
    setTimeout(()=>{if (id===session&&!hasAngle) label.textContent='No sensor'},2000)
  } catch { label.textContent='No sensor' }
}
level.onclick=sensor

let tryDefault=false
function stop(message='Tap to open camera',useDefault=false) {
  tryDefault=useDefault
  session++
  clearTimeout(startTimeout)
  start.disabled=false
  clearInterval(timer)
  if (track) track.onended=null
  track=null
  video.srcObject?.getTracks().forEach(t=>t.stop())
  video.srcObject=null
  window.removeEventListener('deviceorientation',orient)
  hasAngle=false
  finder.classList.remove('live')
  $('welcome').hidden=false
  $('status').hidden=level.hidden=torch.hidden=true
  snap.disabled=false
  snap.setAttribute('aria-label','Open camera')
  $('outline').removeAttribute('points')
  $('grid').style.transform=''
  level.querySelector('b').textContent='—°'
  level.style.color=''
  start.textContent=message
}
start.onclick=async()=>{
  if (start.disabled||track) return
  const id=++session
  start.disabled=snap.disabled=true
  start.textContent='Opening camera…'
  const useDefault=tryDefault
  startTimeout=setTimeout(()=>stop(useDefault?
    'No live camera. Tap to retry the rear camera.':
    'No preview. Tap to retry with the default camera.',!useDefault),10000)
  try {
    const stream=await navigator.mediaDevices.getUserMedia({
      audio:false,video:useDefault?true:{facingMode:'environment'}
    })
    // A late permission grant must not replace a newer camera session.
    if (id!==session||document.hidden) {
      stream.getTracks().forEach(t=>t.stop())
      if (id===session) stop()
      return
    }
    clearTimeout(startTimeout)
    startTimeout=setTimeout(()=>stop('Preview timed out. Tap to retry.'),8000)
    track=stream.getVideoTracks()[0]
    track.onended=()=>stop('Camera disconnected. Tap to retry.')
    video.muted=true
    video.srcObject=stream
    start.textContent='Starting preview…'
    await video.play()
    if (id!==session) return
    clearTimeout(startTimeout)
    torch.hidden=!track.getCapabilities?.()?.torch
    torch.setAttribute('aria-pressed','false')
    finder.classList.add('live')
    snap.setAttribute('aria-label','Take photo, requires 85 out of 100')
    $('welcome').hidden=true
    $('status').hidden=level.hidden=false
    // Keep sensor permission prompts separate from the camera prompt.
    if (window.DeviceOrientationEvent?.requestPermission) level.querySelector('b').textContent='Enable tilt'
    else sensor()
    timer=setInterval(inspect,Math.round(1000/3.5))
    inspect()
  } catch (e) {
    if (id!==session) return
    if (!useDefault && ['NotReadableError','OverconstrainedError','AbortError','NotFoundError'].includes(e.name)) {
      stop('Rear camera unavailable. Tap to retry with the default camera.',true)
      return
    }
    const messages={
      NotAllowedError:'Allow camera access in settings.',
      NotReadableError:'Camera busy. Close other camera apps.',
      NotFoundError:'No camera found.',
      AbortError:'Camera start interrupted.'
    }
    stop((messages[e.name]||'Camera unavailable ('+e.name+').')+' Tap to retry.')
  }
}
window.addEventListener('pagehide',()=>stop())
document.addEventListener('visibilitychange',()=>{if(document.hidden&&track) stop()})
torch.onclick=async()=>{
  const on=torch.getAttribute('aria-pressed')!=='true'
  try {
    await track.applyConstraints({advanced:[{torch:on}]})
    torch.setAttribute('aria-pressed',String(on))
  } catch { torch.hidden=true }
}

// Match object-fit: cover so the outline and saved picture share the preview crop.
function crop() {
  const w=video.videoWidth,h=video.videoHeight
  const ratio=finder.clientWidth/finder.clientHeight
  const width=Math.min(w,Math.round(h*ratio)),height=Math.min(h,Math.round(w/ratio))
  return [Math.floor((w-width)/2),Math.floor((h-height)/2),width,height]
}
function evaluateImage(source,rect) {
  const scale=Math.min(1,480/Math.max(rect[2],rect[3]))
  const w=Math.round(rect[2]*scale),h=Math.round(rect[3]*scale)
  if (preview.width!==w||preview.height!==h) {preview.width=w;preview.height=h}
  ctx.drawImage(source,...rect,0,0,w,h)
  const rgba=ctx.getImageData(0,0,w,h).data
  const gray=new Uint8Array(w*h)
  for (let i=0;i<gray.length;i++) gray[i]=(rgba[i*4]+2*rgba[i*4+1]+rgba[i*4+2])>>2
  return analyze(gray,w,h)
}
function measure(source,rect) {
  const result=evaluateImage(source,rect)
  const {width:w,height:h}=preview
  $('overlay').setAttribute('viewBox','0 0 '+w+' '+h)
  $('outline').setAttribute('points',result.points.map(p=>p.x+','+p.y).join(' '))
  finder.style.setProperty('--quality',result.ready?'var(--lime)':result.score>=70?'#ffda68':'#ff827d')
  $('score').textContent=result.score+'/100'
  $('hint').textContent=result.hint
  return result.ready
}
function inspect() {
  if (!track||saving||document.querySelector('dialog[open]')) return
  snap.disabled=video.readyState<2 || !video.videoWidth || !finder.clientHeight || !measure(video,crop())
}
snap.onclick=async()=>{
  if (!track) return start.click()
  if (snap.disabled||saving||video.readyState<2) return
  saving=snap.disabled=true
  try {
    const rect=crop()
    const canvas=document.createElement('canvas')
    canvas.width=rect[2];canvas.height=rect[3]
    canvas.getContext('2d').drawImage(video,...rect,0,0,canvas.width,canvas.height)
    if (!measure(canvas,[0,0,canvas.width,canvas.height])) return
    await save(canvas)
    finder.animate([{opacity:.35},{opacity:1}],180)
  } catch { window.alert('Photo not saved. Check browser storage and free space.') }
  finally { saving=false; inspect() }
}
const still=$('still')
$('native').onclick=()=>{
  stop()
  still.click()
}
still.onchange=async()=>{
  const file=still.files[0]
  if (!file) return
  still.value=''
  const url=URL.createObjectURL(file)
  start.disabled=snap.disabled=$('native').disabled=true
  start.textContent='Checking photo…'
  try {
    const image=new Image()
    image.src=url
    await image.decode()
    const w=image.naturalWidth,h=image.naturalHeight
    const result=evaluateImage(image,[0,0,w,h])
    if (!result.ready) {
      start.textContent=result.score+'/100 · '+result.hint+'. Tap to open live preview.'
      return
    }
    // Limit memory when a phone returns a full-resolution still.
    const ratio=Math.min(1,3200/Math.max(w,h))
    const canvas=document.createElement('canvas')
    canvas.width=Math.round(w*ratio)
    canvas.height=Math.round(h*ratio)
    canvas.getContext('2d').drawImage(image,0,0,canvas.width,canvas.height)
    await save(canvas)
    start.textContent=result.score+'/100 · Saved. Tap to open live preview.'
  } catch {
    start.textContent='Photo not saved. Check the image and free space. Tap to retry.'
  } finally {
    URL.revokeObjectURL(url)
    start.disabled=snap.disabled=$('native').disabled=false
  }
}
$('gallery').onclick=gallery
