const assert=require('node:assert/strict');
const {test}=require('node:test');
const search=require('../apps/evidence-lab/search.js');
const cases=[
["보증 기간은 구매일로부터 1년입니다.","보증 기간은?","1년"],
["상품의 용량은 500mL입니다.","용량이 얼마인가요?","500mL"],
["배송비는 3,000원입니다.","배송 비용은?","3,000원"],
["제품 가격은 12,000원입니다.","상품 금액은?","12,000원"],
["보증 기간은 1년입니다.","배송비는? ",null],
["구매일로부터 7일 내에 환불할 수 있습니다.","반품 기한은?","환불"],
["품질보증은 2년간 제공됩니다.","워런티 기간은?","2년"],
["이 제품은 세척 시 손으로 닦으세요.","세탁 방법은?","손으로"],
["택배는 영업일 기준 3일 걸립니다.","배송은 며칠 걸려요?","3일"],
["제품 무게는 200g입니다.","제품 무게가 얼마인가요?","200g"],
["배터리 지속 시간은 8시간입니다.","배터리 시간은?","8시간"],
["색상은 검정과 흰색입니다.","색상은 무엇인가요?","검정"],
["제조국은 대한민국입니다.","제조국을 알려주세요.","대한민국"],
["문의는 support@example.com으로 보내세요.","문의 방법은?","support@example.com"],
["가격은 12.5달러입니다. 배송은 무료입니다.","가격은 얼마인가요?","12.5달러"],
["주소는 https://example.com/guide 입니다. 사용법이 있습니다.","주소는?","https://example.com/guide"],
["사용 중 생긴 긁힘은 보증 대상이 아닙니다.","긁힘은 보증 대상인가요?","아닙니다"],
["배송 기간은 3일입니다. 보증 기간은 1년입니다.","보증 기간은?","보증 기간"],
["수리비는 무료입니다. 배송비는 3000원입니다.","배송비는 얼마인가요?","3000원"],
["이용 가능 지역은 서울입니다.","이용 가능 지역은?","서울"],
["입력 정보는 브라우저에 저장됩니다.","입력 정보는 어디에 저장되나요?","브라우저"],
["서비스는 월요일에 시작합니다.","언제 시작합니까?","월요일"],
["구독은 매월 10일에 결제됩니다.","결제일은?","결제"],
["차량 주행거리는 12,000km입니다.","주행거리는 얼마인가요?","12,000km"],
["가격에는 탁송료가 포함되지 않습니다.","탁송료 포함 여부는?","포함되지"],
["가상의 차량은 흰색입니다.","사고 이력은?",null],
["반품 요청은 구매 후 7일 이내입니다.","환불 기간은?","7일"],
["배달은 오전 9시부터 시작합니다.","택배는 언제 시작하나요?","오전 9시"],
["이 제품의 품질보증은 1년입니다.","보증은 언제까지인가요?","1년"],
["설명 ".repeat(400)+"마지막 보증은 3년입니다.","보증 기간은?","3년"]
];
function oldWords(s){return(s.toLowerCase().match(/[가-힣a-z0-9]+/g)||[]).flatMap(w=>{const stem=w.replace(/(인가요|인가|은|는|이|가|을|를|의|에|과|와|도|이란|무엇인가요|무엇|어떻게|얼마|있나요|있습니까|얼마인가요)$/,"");const x=stem.length>=2?stem:w;return x.length>=2?[x]:[]})}
function old(doc,q){const ts=[...new Set(oldWords(q))];return doc.split(/\n\s*\n/).flatMap(p=>p.match(/[^.!?。！？\n]+[.!?。！？]?/g)||[]).map(s=>s.trim()).filter(Boolean).map((s,index)=>({text:s.slice(0,1600),index})).map(x=>({...x,score:ts.reduce((n,t)=>n+(x.text.toLowerCase().includes(t)?1:0),0)})).filter(x=>x.score>0).sort((a,b)=>b.score-a.score||a.index-b.index).slice(0,3)}
function passed(rows,expected){return expected===null?rows.length===0:rows.some(r=>r.text.includes(expected))}
test('30개 개발용 사례와 원문 위치 보존',()=>{assert.equal(cases.length,30);for(const [doc,q] of cases)for(const row of search.retrieve(doc,q)){assert.equal(doc.slice(row.start,row.end),row.text);assert.ok(row.text.length<=700)}});
test('오래된 긴 문장의 뒷부분과 소수점이 보존됨',()=>{const doc="설명 ".repeat(400)+"마지막 보증은 3년입니다.";assert.ok(search.retrieve(doc,"보증 기간은?").some(x=>x.text.includes('3년')));assert.ok(search.retrieve("가격은 12.5달러입니다. 배송은 무료입니다.","가격은?")[0].text.includes('12.5'));});
test('개발용 검색 결과 비교',()=>{let before=0,after=0;const failures=[];cases.forEach(([doc,q,expected],i)=>{if(passed(old(doc,q),expected))before++;if(passed(search.retrieve(doc,q),expected))after++;else failures.push(i+1)});console.log('개발 사례 성공: 기존 '+before+'/30, 변경 '+after+'/30; 미통과 '+failures.join(','));assert.ok(after>=before)});
