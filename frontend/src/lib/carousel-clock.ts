// One clock for all recipe rails: same displacement, same frame, 28px/second.
const listeners=new Set<(distance:number,paused:boolean)=>void>();
const holds=new Set<object>();
let frame=0,last=0,distance=0,pauseUntil=0;
function tick(now:number){
 const paused=holds.size>0||now<pauseUntil||document.hidden;
 if(last&&!paused)distance+=Math.min(now-last,50)*.028;
 last=now;
 for(const listener of listeners)listener(distance,paused);
 frame=listeners.size?requestAnimationFrame(tick):0;
}
export function carouselDistance(){return distance}
export function pauseCarousels(){pauseUntil=performance.now()+3000}
export function holdCarousels(owner:object){holds.add(owner);pauseCarousels()}
export function releaseCarousels(owner:object){holds.delete(owner);pauseCarousels()}
export function subscribeCarousel(listener:(distance:number,paused:boolean)=>void){listeners.add(listener);if(!frame){last=0;frame=requestAnimationFrame(tick)}return()=>{listeners.delete(listener);if(!listeners.size){cancelAnimationFrame(frame);frame=0;last=0}}}
