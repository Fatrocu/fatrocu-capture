import assert from 'node:assert/strict'
import {analyze} from './vision.mjs'
const w=220,h=300
function fixture({x=40,y=36,width=140,height=228,ink=25,blank=false,skew=0}={}) {
  const pixels=new Uint8Array(w*h).fill(35)
  for (let row=0;row<height;row++) {
    for (let col=0;col<width;col++) {
      const mark=!blank && col>12 && col<width-12 && row>14 && row<height-15 && row%12<3 && col%31<26
      pixels[(row+y)*w+x+col+Math.floor(row*skew)]=mark?ink:235
    }
  }
  return pixels
}
const check=options=>analyze(fixture(options),w,h)
for (const opts of [{},{skew:.12}]) {
  const r=check(opts)
  assert.equal(r.points.length,4)
  assert.ok(r.score>=95)
}
for (const opts of [{x:0},{blank:true},{ink:210},{width:60,height:110}]) {
  assert.equal(check(opts).ready,false)
}
assert.equal(analyze(new Uint8Array(w*h),w,h).score,0)
const image=fixture()
const blurred=image.map((_,i)=>{
  let sum=0
  for(let y=-4;y<=4;y++) for(let x=-4;x<=4;x++) sum+=image[i+y*w+x]||35
  return sum/81
})
assert.equal(analyze(blurred,w,h).ready,false)
// On a pale desk, ink can dominate the first histogram split.
const pale=fixture().map(v=>v===35?192:v)
assert.ok(analyze(pale,w,h).score>=95)

for (const [width,score,ready] of [[83,84,false],[84,85,true]]) {
  const result=check({width,height:140})
  assert.equal(result.score,score)
  assert.equal(result.ready,ready)
  assert.equal(result.hint==='Ready to capture',ready)
}
