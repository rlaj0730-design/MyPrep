export const cuisines=['한식','중식','일식','양식','아시안','간식'] as const;
// Show each food tile from the supplied illustration without its embedded label.
const tileLeft=[42,374,706,1038,1370,1702];
export default function CuisineIcon({kind}:{kind:string}){
 const index=Math.max(0,cuisines.indexOf(kind as typeof cuisines[number]));
 return <span className="cuisine-illustrated-icon" aria-hidden="true" style={{backgroundPosition:`${tileLeft[index]/(2048-300)*100}% ${136/(688-300)*100}%`}}/>;
}
