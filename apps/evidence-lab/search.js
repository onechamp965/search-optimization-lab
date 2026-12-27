(function(root){
"use strict";
const stop=new Set(["무엇","무엇인가요","어떻게","얼마","알려주세요","무엇인지","있나요","있습니까","인가요","하나요","할까요","어떤","관련","대해","이것","그것","어디","있어요"]);
const synonyms=[["보증","품질보증","워런티"],["기간","기한","언제까지"],["가격","비용","금액"],["배송","택배","배달"],["세척","세탁","닦기"]];
function words(s){return (s.toLowerCase().match(/[가-힣a-z0-9]+/g)||[]).map(w=>{const x=w.replace(/(인가요|인가|으로부터|에서|에게|까지|부터|에는|으로|를|은|는|이|가|을|의|에|과|와|도)$/,"");return x.length>=2?x:w}).filter(w=>w.length>=2&&!stop.has(w))}
function terms(q){const result=[...new Set(words(q))];return result.map(term=>{const related=synonyms.find(group=>group.includes(term));return related||[term]})}
function chunks(text){const result=[];const pattern=/[^\n]+(?:\n|$)/g;let m;while((m=pattern.exec(text))){let line=m[0].replace(/\n$/,"");if(!line.trim())continue;let start=0;for(let i=0;i<line.length;i++){const c=line[i];const decimal=c==="."&&/\d/.test(line[i-1]||"")&&/\d/.test(line[i+1]||"");if(/[.!?。！？]/.test(c)&&!decimal&&(i===line.length-1||/\s/.test(line[i+1]||""))){push(line.slice(start,i+1),m.index+start);start=i+1}}if(start<line.length)push(line.slice(start),m.index+start)}
function push(raw,offset){const left=raw.search(/\S/);if(left<0)return;const trimmed=raw.trim();const abs=offset+left;let pos=0;while(pos<trimmed.length){let end=Math.min(pos+700,trimmed.length);if(end<trimmed.length){const space=trimmed.lastIndexOf(" ",end);if(space>pos+300)end=space}const part=trimmed.slice(pos,end);result.push({text:part,start:abs+pos,end:abs+end});if(end===trimmed.length)break;pos=end}}
return result}
function retrieve(doc,q){const groups=terms(q);if(!groups.length)return [];return chunks(doc).map((x,index)=>({...x,index,score:groups.reduce((sum,group)=>sum+(group.some(t=>x.text.toLowerCase().includes(t))?1:0),0)})).filter(x=>x.score>0).sort((a,b)=>b.score-a.score||a.index-b.index).slice(0,3).map((x,i)=>({...x,id:"E"+(i+1)}))}
const api={words,chunks,retrieve};if(typeof module!=="undefined"&&module.exports)module.exports=api;else root.EvidenceSearch=api;
})(typeof globalThis!=="undefined"?globalThis:this);
