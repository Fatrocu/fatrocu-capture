import {analyze} from './vision.mjs'
import {gallery, save} from './gallery.js'

const $=id=>document.getElementById(id)
const video=document.querySelector('video')
const finder=$('finder')
const start=$('start'),snap=$('snap'),level=$('level'),torch=$('torch')
const preview=document.createElement('canvas')
const ctx=preview.getContext('2d',{willReadFrequently:true})
let track,timer,starting=false,saving=false,hasAngle=false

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
  if (hasAngle) return
  const label=level.querySelector('b')
  try {
    if (!window.DeviceOrientationEvent) throw Error()
    if (DeviceOrientationEvent.requestPermission) await DeviceOrientationEvent.requestPermission()
    window.addEventListener('deviceorientation',orient)
    setTimeout(()=>{if (!hasAngle) label.textContent='No sensor'},2000)
  } catch { label.textContent='No sensor' }
}
level.onclick=sensor

function stop() {
  clearInterval(timer)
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
  start.textContent='Tap to open camera'
}
start.onclick=async()=>{
  if (starting) return
  starting=start.disabled=snap.disabled=true
  sensor()
  try {
    const stream=await navigator.mediaDevices.getUserMedia({
      audio:false,video:{facingMode:{ideal:'environment'},width:{ideal:2560},height:{ideal:1920}}
    })
    video.srcObject=stream
    track=stream.getVideoTracks()[0]
    track.onended=stop
    await video.play()
    if (document.hidden||!track) return stop()
    torch.hidden=!track.getCapabilities?.().torch
    torch.setAttribute('aria-pressed','false')
    finder.classList.add('live')
    snap.setAttribute('aria-label','Take photo, requires 95 out of 100')
    $('welcome').hidden=true
    $('status').hidden=level.hidden=false
    timer=setInterval(inspect,180)
    inspect()
  } catch (e) {
    stop()
    start.textContent=e.name==='NotAllowedError'?
      'Allow camera access in settings. Tap to retry.':
      'Camera unavailable. Tap to retry.'
  } finally { starting=start.disabled=false }
}
window.addEventListener('pagehide',stop)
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
function measure(source,rect) {
  const scale=Math.min(1,480/Math.max(rect[2],rect[3]))
  const w=Math.round(rect[2]*scale),h=Math.round(rect[3]*scale)
  if (preview.width!==w||preview.height!==h) {preview.width=w;preview.height=h}
  ctx.drawImage(source,...rect,0,0,w,h)
  const rgba=ctx.getImageData(0,0,w,h).data
  const gray=new Uint8Array(w*h)
  for (let i=0;i<gray.length;i++) gray[i]=(rgba[i*4]+2*rgba[i*4+1]+rgba[i*4+2])>>2
  const result=analyze(gray,w,h)
  $('overlay').setAttribute('viewBox','0 0 '+w+' '+h)
  $('outline').setAttribute('points',result.points.map(p=>p.x+','+p.y).join(' '))
  finder.style.setProperty('--quality',result.score>=95?'var(--lime)':result.score>=70?'#ffda68':'#ff827d')
  $('score').textContent=result.score+'/100'
  $('hint').textContent=result.hint
  return result.score
}
function inspect() {
  if (!track||saving||document.querySelector('dialog[open]')) return
  snap.disabled=video.readyState<2 || !video.videoWidth || !finder.clientHeight || measure(video,crop())<95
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
    if (measure(canvas,[0,0,canvas.width,canvas.height])<95) return
    await save(canvas)
    finder.animate([{opacity:.35},{opacity:1}],180)
  } catch { window.alert('Photo not saved. Check browser storage and free space.') }
  finally { saving=false; inspect() }
}
$('gallery').onclick=gallery
