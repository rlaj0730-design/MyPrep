export async function readJsonResponse(response:Response,label:string):Promise<unknown>{
  const text=await response.text();
  if(!text.trim())throw new Error(`${label} 응답이 비어 있어요. (HTTP ${response.status})`);
  try{return JSON.parse(text);}catch{throw new Error(`${label} 응답 형식을 확인하지 못했어요. (HTTP ${response.status})`);}
}
