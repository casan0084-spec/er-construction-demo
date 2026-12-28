import {copy} from './content.js'
import {stageAt,filmPath,still,valid,sendEstimate} from './model.js?v=2'
const $=s=>document.querySelector(s), all=s=>[...document.querySelectorAll(s)]
const motion=matchMedia('(prefers-reduced-motion: reduce)'), portrait=matchMedia('(orientation:portrait)')
const video=$('video'),scene=$('#scene'),toggle=$('#toggle')
const HOLD=7000, FADE=1050
let t=copy.en,language='en',playing=!motion.matches,visible=false
let mode='poster', phase=motion.matches?'rest':'run',elapsed=0,time=0,index=motion.matches?6:0
let frame,lastTick,generation=0,currentImage,waiting

function render(){
 const heading=$('h1')
 if(heading.textContent!==t.heads[index]&&!motion.matches)heading.animate([{opacity:0},{opacity:1}],420)
 heading.textContent=t.heads[index]
 $('#last').hidden=index!==6
 toggle.dataset.playing=String(playing)
 for(const [button,label] of [[toggle,playing?t.pause:t.play],[$('#again'),t.replay]]){
  button.setAttribute('aria-label',label)
  button.title=label
 }
}
function showStill(i){
 const src=still(i,portrait.matches)
 if(currentImage?.getAttribute('src')===src)return
 const img=new Image()
 img.alt=''
 img.fetchPriority='high'
 currentImage=img
 img.onload=()=>{
  if(img!==currentImage)return
  const old=video.previousElementSibling
  scene.insertBefore(img,video)
  if(phase==='run'&&i===0)clearFade()
  if(old&&i!==0&&mode==='stills'&&!motion.matches&&phase!=='fade')img.animate([{opacity:0},{opacity:1}],750)
  if(old)setTimeout(()=>old.remove(),800)
  if(mode==='poster'&&phase!=='rest')loadFilm()
 }
 img.src=src
}
function change(i){
 if(i===index)return
 index=i
 if(mode!=='film'&&mode!=='frames')showStill(i)
 render()
}
function hold(){
 if(phase!=='run')return
 change(6)
 phase='hold'
 elapsed=0
 sync()
}
// iPhones in Low Power Mode refuse to autoplay video, so the same film is drawn frame by frame.
const canvas=document.createElement('canvas'),FPS=12
canvas.width=720
canvas.height=1440
video.after(canvas)
let frames,wanted=-1,drawn=-1,decoding=false
async function loadFrames(){
 const response=await fetch('media/film-tall.bin?v=2')
 if(!response.ok)throw new Error('frames')
 const bytes=new Uint8Array(await response.arrayBuffer()),list=[]
 let start=0
 for(let i=bytes.indexOf(255);i>=0&&i<bytes.length-1;i=bytes.indexOf(255,i+1)){
  if(bytes[i+1]!==217)continue
  list.push(new Blob([bytes.subarray(start,i+2)],{type:'image/jpeg'}))
  start=i+2
 }
 if(!list.length)throw new Error('frames')
 return list
}
async function draw(at){
 wanted=Math.min(frames.length-1,Math.max(0,Math.floor(at*FPS)))
 if(decoding)return
 decoding=true
 try{
  while(wanted!==drawn){
   const next=wanted,picture=await createImageBitmap(frames[next])
   canvas.getContext('2d').drawImage(picture,0,0,canvas.width,canvas.height)
   picture.close()
   drawn=next
  }
 }catch{
  if(mode==='frames')stills()
 }finally{decoding=false}
}
function stills(){
 mode='stills'
 canvas.classList.remove('ready')
 showStill(index)
 sync()
}
async function fallback(){
 clearTimeout(waiting)
 const token=++generation
 video.pause()
 video.classList.remove('ready')
 video.removeAttribute('src')
 video.load()
 if(!portrait.matches)return stills()
 mode='loading-frames'
 sync()
 try{
  frames??=await loadFrames()
  if(token!==generation)return
  await draw(phase==='run'?time:99)
  if(token!==generation)return
  mode='frames'
  canvas.classList.add('ready')
  sync()
 }catch{if(token===generation)stills()}
}
function loadFilm(){
 const token=++generation
 mode='loading'
 canvas.classList.remove('ready')
 video.classList.remove('ready')
 const ready=()=>{
  if(token!==generation||mode!=='loading')return
  clearTimeout(waiting)
  mode='film'
  const at=phase==='run'?Math.min(time,video.duration):Math.max(0,video.duration-.04)
  if(Math.abs(video.currentTime-at)>.4)video.currentTime=at
  video.classList.add('ready')
  sync()
 }
 video.oncanplay=video.onplaying=ready
 clearTimeout(waiting)
 waiting=setTimeout(()=>{if(token===generation&&mode==='loading')fallback()},12000)
 video.onerror=()=>{if(token===generation)fallback()}
 video.onended=()=>{if(token===generation&&mode==='film'&&video.ended)hold()}
 video.muted=true
 video.poster=still(index,portrait.matches)
 video.preload='auto'
 video.src=filmPath(portrait.matches)
 sync()
}
function clearFade(){
 scene.style.setProperty('--fade',0)
 $('#dissolve')?.remove()
}
function restart(){
 phase='run'
 time=elapsed=0
 playing=true
 if(mode==='film'){
  if(phase==='run'&&$('#dissolve'))video.addEventListener('seeked',clearFade,{once:true})
  video.currentTime=0
 }else if(mode==='frames')draw(0).then(clearFade)
 else if(currentImage?.getAttribute('src')===still(0,portrait.matches))clearFade()
 index=0
 if(mode!=='film'&&mode!=='frames')showStill(0)
 if(mode==='stills'||mode==='poster'&&currentImage?.complete)loadFilm()
 render()
 sync()
}
function tick(now){
 const delta=Math.max(0,now-lastTick)
 lastTick=now
 if(phase==='run'&&!mode.startsWith('loading')){
  time=mode==='film'?video.currentTime:time+delta/1000
  if(mode==='frames')draw(time)
  change(stageAt(time))
  if(mode!=='film'&&time>=15.1)return hold()
 }else if(phase==='hold'){
  elapsed+=delta
  if(elapsed>=HOLD){
   if(motion.matches){playing=false;phase='rest';sync();return}
   phase='fade'
   elapsed=0
   const first=new Image()
   first.alt=''
   first.id='dissolve'
   first.src=still(0,portrait.matches)
   scene.append(first)
  }
 }else if(phase==='fade'){
  elapsed+=delta
  const fraction=Math.min(1,elapsed/FADE)
  scene.style.setProperty('--fade',fraction*fraction*(3-2*fraction))
  if(fraction===1)return restart()
 }
 frame=requestAnimationFrame(tick)
}
function sync(){
 cancelAnimationFrame(frame)
 render()
 const active=playing&&visible&&!document.hidden
 if(!active||phase!=='run')video.pause()
 else if(mode==='film'||mode==='loading'){
  const token=generation
  video.play().catch(err=>{if(token===generation&&err.name!=='AbortError')fallback()})
 }
 if(active&&mode!=='poster'){
  lastTick=performance.now()
  frame=requestAnimationFrame(tick)
 }
}
toggle.onclick=()=>{
 if(phase==='rest')return restart()
 playing=!playing
 sync()
}
$('#again').onclick=restart
new IntersectionObserver(([entry])=>{visible=entry.isIntersecting;sync()}).observe($('#opening'))
document.addEventListener('visibilitychange',sync)
// Low Power Mode on iPhones refuses autoplay until the visitor touches the page.
for(const event of ['touchend','click'])document.addEventListener(event,e=>{
 if(mode==='stills'&&playing&&visible&&!e.target.closest('#toggle,#again'))restart()
})
portrait.onchange=()=>{
 if($('#dissolve'))$('#dissolve').src=still(0,portrait.matches)
 showStill(index)
 if(mode!=='poster')loadFilm()
}
motion.onchange=()=>{
 if(!motion.matches)return
 playing=false
 phase='rest'
 generation++
 video.pause()
 video.removeAttribute('src')
 video.load()
 video.classList.remove('ready')
 $('#dissolve')?.remove()
 canvas.classList.remove('ready')
 mode='poster'
 index=6
 showStill(6)
 sync()
}
showStill(index)

const fields=['name','tel','address-level2','type','message'].map((name,i)=>{
 const wrap=document.createElement('div')
 const el=document.createElement(i===3?'select':i===4?'textarea':'input')
 el.name=el.id=name
 el.required=true
 if(i<3)el.autocomplete=name
 if(i===1)el.type='tel'
 const label=document.createElement('label'),error=document.createElement('small')
 label.htmlFor=name
 error.id='error'+i
 el.setAttribute('aria-describedby',error.id)
 wrap.append(label,el,error)
 $('#fields').append(wrap)
 function check(){
  const ok=valid(i,el.value)
  el.setAttribute('aria-invalid',!ok)
  error.textContent=ok?'':t.errors[i]
  return ok
 }
 el.oninput=()=>{if(error.textContent)check()}
 return {label,el,error,check}
})
$('form').oninput=()=>$('#status').textContent=''
$('form').onsubmit=e=>{
 e.preventDefault()
 const errors=fields.filter(f=>!f.check())
 if(errors.length)return errors[0].el.focus()
 $('#status').textContent=sendEstimate(t)
 $('#status').focus()
}
$('a[href="#privacy"]').onclick=()=>$('#privacy').open=true
function translate(){
 t=copy[language]
 document.documentElement.lang=language
 document.title=t.company+' | '+t.title
 all('[data-t]').forEach(el=>el.textContent=t[el.dataset.t])
 $('#language').lang=language==='en'?'es':'en'
 $('ul').replaceChildren(...t.work.map(text=>{const item=document.createElement('li');item.textContent=text;return item}))
 $('#project img').alt=t.door
 $('footer img').alt=t.company

 all('details p').forEach((p,i)=>p.textContent=t.notes[i])
 fields.forEach(({label,el,error,check},i)=>{
  label.textContent=t.fields[i]
  if(i===3){
   const value=el.value
   el.replaceChildren(...[t.choose,...t.work,t.other].map((s,j)=>new Option(s,j?String(j):'')))
   el.value=value
  }
  if(error.textContent)check()
 })
 if($('#status').textContent)$('#status').textContent=t.result
 render()
}
$('#language').onclick=()=>{language=language==='en'?'es':'en';translate()}
translate()
const deferred=new IntersectionObserver(entries=>{
 for(const entry of entries)if(entry.isIntersecting){
  entry.target.src=entry.target.dataset.src
  deferred.unobserve(entry.target)
 }
},{rootMargin:'160px'})
all('img[data-src]').forEach(img=>deferred.observe(img))
