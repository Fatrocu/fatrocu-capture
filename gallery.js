const $=id=>document.getElementById(id)
const album=$('album'),photo=$('photo'),icon=$('gallery')
let db,thumbnail,selected
const urls=[]

function open() {
  return new Promise((resolve,reject)=>{
    const request=indexedDB.open('fatrocu-capture',1)
    request.onupgradeneeded=()=>{
      request.result.createObjectStore('photos',{autoIncrement:true})
      request.result.createObjectStore('thumbs')
    }
    request.onsuccess=()=>resolve(request.result)
    request.onerror=()=>reject(request.error)
  })
}

async function access(mode,action) {
  db??=await open()
  return new Promise((resolve,reject)=>{
    const tx=db.transaction(['photos','thumbs'],mode)
    tx.onabort=()=>reject(tx.error)
    const result=action(tx.objectStore('photos'),tx.objectStore('thumbs'))
    tx.oncomplete=()=>resolve(result?.result)
  })
}
function jpeg(canvas) {
  return new Promise((resolve,reject)=>canvas.toBlob(b=>b?resolve(b):reject(Error()),'image/jpeg',.94))
}

export async function save(canvas) {
  const mini=document.createElement('canvas')
  mini.width=180
  mini.height=Math.round(180*canvas.height/canvas.width)
  mini.getContext('2d').drawImage(canvas,0,0,mini.width,mini.height)
  const [image,thumb]=await Promise.all([jpeg(canvas),jpeg(mini)])
  await access('readwrite',(photos,thumbs)=>{
    const add=photos.add(image)
    add.onsuccess=()=>thumbs.add(thumb,add.result)
  })
  setIcon(thumb)
}

function setIcon(blob) {
  if (thumbnail) URL.revokeObjectURL(thumbnail)
  thumbnail=blob?URL.createObjectURL(blob):null
  icon.style.backgroundImage=thumbnail?'url('+thumbnail+')':''
  icon.querySelector('svg').style.display=thumbnail?'none':''
}
function clear() {
  $('photos').replaceChildren()
  urls.splice(0).forEach(url=>URL.revokeObjectURL(url))
}
album.onclose=clear
album.querySelector('button').onclick=()=>album.close()
photo.querySelector('button').onclick=()=>photo.close()
photo.onclose=()=>{
  URL.revokeObjectURL($('download').href)
  $('download').removeAttribute('href')
  photo.querySelector('img').removeAttribute('src')
}
function storageError() { window.alert('Cannot access the gallery. Check browser storage settings.') }
async function view(key) {
  try {
    const blob=await access('readonly',photos=>photos.get(key))
    if (!blob||!album.open||photo.open) return
    selected=key
    const url=URL.createObjectURL(blob)
    $('download').href=url
    $('download').download='Fatrocu-'+key+'.jpg'
    photo.querySelector('img').src=url
    photo.showModal()
  } catch { storageError() }
}
$('remove').onclick=async()=>{
  if (!confirm('Permanently delete this photo from this browser?')) return
  try {
    await access('readwrite',(photos,thumbs)=>{
      photos.delete(selected)
      thumbs.delete(selected)
    })
    photo.close()
    await gallery()
  } catch { storageError() }
}
export async function gallery() {
  try {
    const rows=[]
    await access('readonly',(_,thumbs)=>{
      const cursor=thumbs.openCursor(null,'prev')
      cursor.onsuccess=()=>{
        if (cursor.result) {
          rows.push([cursor.result.key,cursor.result.value])
          cursor.result.continue()
        }
      }
    })
    clear()
    setIcon(rows[0]?.[1])
    $('empty').hidden=rows.length>0
    for (const [key,blob] of rows) {
      const button=document.createElement('button')
      const image=new Image()
      image.loading='lazy'
      image.src=URL.createObjectURL(blob)
      image.alt='Open photo '+key
      urls.push(image.src)
      button.append(image)
      button.onclick=()=>view(key)
      $('photos').append(button)
    }
    album.showModal()
  } catch { storageError() }
}
access('readonly',(_,thumbs)=>thumbs.openCursor(null,'prev'))
  .then(cursor=>setIcon(cursor?.value)).catch(()=>{})
