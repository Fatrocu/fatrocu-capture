const cross = (a,b,c) => (b.x-a.x)*(c.y-a.y) - (b.y-a.y)*(c.x-a.x)
const clamp = n => Math.max(0,Math.min(1,n))

// The two outermost pixels of each row suffice for a component's convex hull.
function corners(left,right,top,bottom) {
  const hull = []
  for (const side of [right,left]) {
    const start = hull.length
    for (let i=top;i<=bottom;i++) {
      const y = side===right ? i : bottom+top-i
      const point = {x:side[y],y}
      while (hull.length>=start+2 && cross(hull.at(-2),hull.at(-1),point)<=0) hull.pop()
      hull.push(point)
    }
  }
  // Remove the least significant bend until only the paper corners remain.
  while (hull.length>4) {
    let min=Infinity, index=0
    for (let i=0;i<hull.length;i++) {
      const cost=Math.abs(cross(hull.at(i-1),hull[i],hull[(i+1)%hull.length]))
      if (cost<min) { min=cost; index=i }
    }
    hull.splice(index,1)
  }
  return hull
}

export function analyze(gray,w,h) {
  const size=w*h
  const hist=new Uint32Array(256)
  for (const v of gray) hist[v]++
  // Otsu split between page and background, for either polarity.
  const sum=hist.reduce((n,c,i)=>n+i*c,0)
  let count=0,partial=0,best=0,threshold=0
  for (let i=0;i<255;i++) {
    count+=hist[i]; partial+=hist[i]*i
    if (!count || count===size) continue
    const contrast=(sum-partial)/(size-count)-partial/count
    const merit=count*(size-count)*contrast*contrast
    if (merit>best) { best=merit; threshold=i }
  }
  const empty={score:0,ready:false,points:[],hint:'Fit one page inside the frame'}
  if (!best) return empty
  let candidate=locate(gray,w,h,threshold)
  if (!candidate) {
    // Ink may be darker than both paper and desk. Try separating the two lighter surfaces.
    let rim=0,bright=255,above=0
    for (let x=0;x<w;x++) rim+=gray[x]+gray[size-w+x]
    for (let y=0;y<h;y++) rim+=gray[y*w]+gray[y*w+w-1]
    rim/=2*(w+h)
    while (bright>0 && (above+=hist[bright])<size*.08) bright--
    const split=(rim+bright)/2
    if (bright-rim>18 && split>threshold+10) candidate=locate(gray,w,h,split)
  }
  if (!candidate) return empty
  return quality(gray,w,h,candidate)
}

function locate(gray,w,h,threshold) {
  const size=w*h
  const seen=new Uint8Array(size),queue=new Int32Array(size)
  const left=new Int32Array(h),right=new Int32Array(h)
  let candidate=null
  function visit(i,light) {
    if (!seen[i] && (gray[i]>threshold)===light) {
      seen[i]=1
      queue[tail++]=i
    }
  }
  let tail
  for (let seed=0;seed<size;seed++) {
    if (seen[seed]) continue
    const light=gray[seed]>threshold
    tail=0
    visit(seed,light)
    let top=h,bottom=0,border=false
    for (let j=0;j<tail;j++) {
      const i=queue[j], x=i%w,y=(i/w)|0
      if (x<2||x>=w-2||y<2||y>=h-2) border=true
      if (x) visit(i-1,light)
      if (x<w-1) visit(i+1,light)
      if (y) visit(i-w,light)
      if (y<h-1) visit(i+w,light)
      if (y<top || y>bottom) {
        top=Math.min(top,y); bottom=Math.max(bottom,y)
        left[y]=right[y]=x
      } else {
        left[y]=Math.min(left[y],x);right[y]=Math.max(right[y],x)
      }
    }
    if (border || tail<size*.055 || bottom-top<12) continue
    const p=corners(left,right,top,bottom)
    const turns=p.map((a,i)=>cross(a,p[(i+1)%4],p[(i+2)%4]))
    const area=(turns[0]+turns[2])/2
    if (area<size*.075 || tail/area<.48 || tail/area>1.12 ||
        Math.min(...turns)<area*.45 || area<=(candidate?.area??0)) continue
    candidate={points:p,area,top,bottom}
  }
  return candidate
}

function quality(gray,w,h,candidate) {
  const size=w*h
  const {points,area,top,bottom}=candidate
  // Exclude the page edge. A sharp silhouette around a blank page is not text.
  let high=0,edges=0,strong=0,samples=0,brightness=0
  const limits=points.map((p,i)=>Math.hypot(p.x-points[(i+1)%4].x,p.y-points[(i+1)%4].y)*4)
  for (let y=top+2;y<=bottom-2;y++) {
    const rowStart=y*w
    let start=2,end=w-3
    for (let k=0;k<4;k++) {
      const a=points[k],b=points[(k+1)%4],dy=b.y-a.y
      const dist=(b.x-a.x)*(y-a.y)-limits[k]
      if (dy>0) end=Math.min(end,Math.floor(a.x+dist/dy))
      else if (dy<0) start=Math.max(start,Math.ceil(a.x+dist/dy))
      else if (dist<0) end=-1
    }
    for (let x=start;x<=end;x++) {
      const i=rowStart+x
      samples++; brightness+=gray[i]
      const edge=Math.max(Math.abs(gray[i]-gray[i+1]),Math.abs(gray[i]-gray[i+w]))
      if (edge>14) {
        edges++
        if (edge>42) strong++
        high+=Math.min(140,edge)
      }
    }
  }
  const measures=[
    [clamp((area/size-.075)/.205),30,'Move closer'],
    [clamp(strong/(samples*.013||1)),25,'Check text and glare'],
    [clamp((high/(edges||1)-20)/45),35,'Hold still for focus'],
    [clamp(brightness/(samples*100||1)),10,'Add more light']
  ]
  const losses=measures.map(([value,weight])=>(1-value)*weight)
  const score=Math.round(100-losses.reduce((a,b)=>a+b))
  const ready=score>=85
  return {points,score,ready,hint:ready?'Ready to capture':measures[losses.indexOf(Math.max(...losses))][2]}
}
