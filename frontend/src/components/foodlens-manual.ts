// 복합 재료명 안의 공백은 유지하고 쉼표/줄바꿈으로 재료를 나눈다.
export function parseFoodlensManual(value:string):string[]{
  const seen=new Set<string>();
  return value.normalize("NFC").split(/[,，、\n\r]+/).map(name=>name.trim()).filter(name=>{
    const key=name.replace(/\s/g,"");
    if(!key||seen.has(key))return false;
    seen.add(key);return true;
  });
}
export function manualCandidates(names:string[]){
  return names.map(name=>({name,confidence:1,selected:true}));
}
