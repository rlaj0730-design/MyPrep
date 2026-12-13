import {spawn,spawnSync} from 'node:child_process';
import {readFileSync,existsSync} from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {createGateway} from './gateway.mjs';
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'../..');
const probe=spawnSync('cloudflared',['--version'],{encoding:'utf8',windowsHide:true});
if(probe.error||probe.status!==0){console.error('cloudflared가 필요해요. PowerShell: winget install --id Cloudflare.cloudflared -e\n설치 후 VS Code를 다시 열어 주세요.');process.exit(1);}
const envPath=path.join(root,'server','.env');
if(existsSync(envPath)){
  const match=readFileSync(envPath,'utf8').match(/^\s*APP_PUBLIC_ORIGIN\s*=\s*([^\r\n]*)/m);
  const configured=match?.[1].trim().replace(/^['"]|['"]$/g,'');
  if(configured&&configured!=='http://localhost:5173'){console.error('server/.env의 APP_PUBLIC_ORIGIN이 별도로 설정돼 있어요. 이번 로컬 공유는 http://localhost:5173 설정이 필요해요. 기존 값을 변경하기 전에 확인해 주세요.');process.exit(1);}
}
for(const [url,label]of [['http://localhost:5173/','프론트엔드'],['http://127.0.0.1:3001/api/health','백엔드·DB']]){
  try{const r=await fetch(url,{signal:AbortSignal.timeout(15000)});if(!r.ok)throw Error();if(label==='백엔드·DB'){const d=await r.json();if(d.success!==true)throw Error();}}
  catch{console.error(`${label} 연결을 확인해 주세요. 두 서버를 먼저 켜두어야 해요.`);process.exit(1);}
}
const gateway=createGateway();
await new Promise((resolve,reject)=>{gateway.server.once('error',reject);gateway.server.listen(8787,'127.0.0.1',resolve);}).catch(()=>{console.error('8787 포트를 사용할 수 없어요. 기존 공유 터미널을 종료해 주세요.');process.exit(1);});
console.log('임시 공유 주소를 준비 중이에요.');
const tunnel=spawn('cloudflared',['tunnel','--url','http://127.0.0.1:8787'],{windowsHide:true});
let announced=false,buffer='';
const timer=setTimeout(()=>{if(!announced){console.error('공유 주소 생성이 지연되고 있어요. 인터넷 연결과 cloudflared 로그를 확인해 주세요.');stop(1);}},60000);
function log(chunk){
  const value=chunk.toString();process.stdout.write(value);buffer=(buffer+value).slice(-12000);
  const found=buffer.match(/https:\/\/[a-z0-9]+(?:-[a-z0-9]+)*\.trycloudflare\.com\b/);
  if(found&&!announced){announced=true;clearTimeout(timer);gateway.setOrigin(found[0]);
    console.log(`\n===== MyPrep 모바일 공유 =====\n접속 주소: ${found[0]}\n시연 접속 코드: ${gateway.code}\n팀원에게 주소와 접속 코드를 전달해 주세요.\n이 터미널과 프론트·백엔드, DB PC를 켜두세요.\n종료: Ctrl+C (최대 8시간)\n=============================\n`);
  }
}
tunnel.stdout.on('data',log);tunnel.stderr.on('data',log);
function stop(code=0){clearTimeout(timer);if(!tunnel.killed)tunnel.kill();gateway.server.close();setTimeout(()=>process.exit(code),300).unref();}
tunnel.once('error',()=>{console.error('공유 프로그램 실행 실패. cloudflared 설치를 확인해 주세요.');stop(1);});
tunnel.once('exit',code=>stop(code||0));
process.once('SIGINT',()=>stop());process.once('SIGTERM',()=>stop());
