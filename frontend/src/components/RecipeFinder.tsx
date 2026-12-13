'use client';
import {useEffect,useRef,useState} from 'react';
import {ArrowLeft,ArrowRight,Check,ChevronRight,Clock,RotateCcw} from 'lucide-react';
import type {Recipe} from '../lib/recipes';
import {defaultTasteAnswers,recommendByTaste,tasteQuestions,type TasteAnswers} from '../lib/taste-recommendation';
type Props={recipes:Recipe[];onOpen:(r:Recipe,tab:'ingredients'|'cooking')=>void};
export default function RecipeFinder({recipes,onOpen}:Props){
 const [step,setStep]=useState(0),[answers,setAnswers]=useState<TasteAnswers>({...defaultTasteAnswers}),[resultPage,setResultPage]=useState(1);
 const heading=useRef<HTMLHeadingElement>(null),interacted=useRef(false);
 useEffect(()=>{if(interacted.current)heading.current?.focus({preventScroll:true})},[step]);
 const results=recommendByTaste(recipes,answers),question=tasteQuestions[step];
 const selectedLabels=tasteQuestions.map(q=>q.options.find(o=>o.id===answers[q.key])?.label).filter(Boolean);
 function choose(id:string){setAnswers(a=>({...a,[question.key]:id}));setResultPage(1);interacted.current=true;setStep(step+1)}
 function restart(){setAnswers({...defaultTasteAnswers});setStep(0);setResultPage(1);interacted.current=true}
 return <section className="recipe-finder rf-taste-finder" aria-label="입맛에 맞는 밀프렙 추천"><div className="tf-top"><span>오늘 입맛에 맞춰 골라봐요</span>{question?<span className="tf-progress" aria-label={'질문 '+(step+1)+' / 3'}>{tasteQuestions.map((q,i)=><i key={q.key} className={i<=step?'active':''}/>)}<small>{step+1} / 3</small></span>:<button className="rf-back" onClick={restart}><RotateCcw size={14}/>다시 골라보기</button>}</div>
 <div className="rf-stage"><div className="rf-stage-heading"><h2 ref={heading} tabIndex={-1}>{question?.title||'오늘은 이런 한 끼, 어떠세요?'}</h2>{step>0&&<button className="rf-back" onClick={()=>{interacted.current=true;setStep(s=>s-1)}}><ArrowLeft size={14}/>이전으로</button>}</div>
 {question?<><p className="rf-description">{question.description}</p><div className="tf-options">{question.options.map(o=><button key={o.id} className={answers[question.key]===o.id&&o.id!=='any'?'is-selected':''} onClick={()=>choose(o.id)}><span><b>{o.label}</b><small>{o.detail}</small></span>{answers[question.key]===o.id&&o.id!=='any'?<Check size={18}/>:<ChevronRight size={18}/>}</button>)}</div></>:<><div className="tf-answer-summary">{selectedLabels.map(label=><span key={label}>{label}</span>)}</div><p className="rf-description">골라주신 맛·식감·시간에 가까운 메뉴부터 모았어요. 마음에 드는 메뉴를 누르면 바로 레시피로 가요.</p><div className="rf-results">{results.slice((resultPage-1)*4,resultPage*4).map(({recipe:r,reasons})=><button className="rf-result" key={r.id} onClick={()=>onOpen(r,'cooking')}><img src={r.image} alt={r.name+' 밀프렙 연출 이미지'} loading="lazy"/><div><span>{r.category} · <Clock size={11}/>{r.time}분</span><h4>{r.name}</h4><p>{reasons.slice(0,2).join(' · ')}</p></div><ArrowRight size={18}/></button>)}</div>{results.length>4&&<div className="rf-results-pages"><button disabled={resultPage===1} onClick={()=>setResultPage(p=>p-1)}>이전 메뉴</button><span>{resultPage} / {Math.ceil(results.length/4)}</span><button disabled={resultPage>=Math.ceil(results.length/4)} onClick={()=>setResultPage(p=>p+1)}>다음 메뉴</button></div>}{!results.length&&<div className="rf-no-results"><p>{recipes.length?'고른 시간 안에 만들 메뉴가 아직 없어요. 시간 조건을 바꿔보세요.':'추천할 메뉴가 없어요. 마이페이지에서 숨긴 메뉴를 해제해 주세요.'}</p><button className="rf-primary" onClick={restart}>처음부터 다시 고르기</button></div>}<p className="tf-recommend-note">시연 메뉴에 정리한 맛·식감 특징을 바탕으로 골라요. 맛과 식감이 모두 맞지 않으면, 고른 시간 안에서 가까운 메뉴도 보여드려요.</p></>}
 </div></section>
}
