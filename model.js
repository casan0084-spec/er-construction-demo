export const cues=[0,.94,1.75,3.5,6.31,9.25,13.5]
export const stageAt=time=>Math.max(0,cues.findLastIndex(c=>time>=c))
export const filmPath=tall=>'media/film-'+(tall?'tall':'wide')+'.mp4?v=2'
export const still=(index,portrait)=>'media/'+(portrait?'p':'')+(index+1)+'.jpg?v=2'
export function valid(i,value){
 if(i!==1)return Boolean(value.trim())
 return /^[+() .\d-]+$/.test(value)&&/^1?\d{10}$/.test(value.replace(/\D/g,''))
}
export function sendEstimate(content){return content.result}
