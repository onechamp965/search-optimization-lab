# Search Optimization Lab

SEO·AEO·GEO 콘텐츠를 점검하고, 검색 관찰을 기록해 같은 조건의 변화를 비교하는 브라우저 도구 모음입니다. Evidence Lab은 제공한 텍스트에서 근거를 찾고 답변과 사람의 평가를 기록합니다.

[포트폴리오](https://chae-junhyeok-public-portfolio.vercel.app/#projects) · [검색 실험 워크스페이스](https://chae-junhyeok-public-portfolio.vercel.app/apps/search-experiments/index.html)

## 도구

| 도구 | 목적 | 주요 기능 |
| --- | --- | --- |
| [Evidence Lab](apps/evidence-lab/) | 근거 기반 답변 실험 | 텍스트 검색, 선택적 AI 근거 선택, 사람의 평가 기록 |
| [Search Content Lab](apps/search-content-lab/) | 콘텐츠 구조 점검 | 제목·설명·질문·본문 점검, 근거 표현 표시, 수정 전후 비교와 Markdown 내보내기 |
| [AI Search Benchmark](apps/ai-search-benchmark/) | 검색 관찰 기록 | 검색 서비스별 수동 기록, 조건별 추세, JSON 가져오기와 내보내기 |
| [Search Experiments](apps/search-experiments/) | 실험 연결 | 실험·콘텐츠 버전·검색 관찰과 사람 및 모델 평가 기록 연결 |

## 기여와 기술

독립 프로젝트로 세 도구와 공통 저장 흐름을 구성했습니다. JavaScript 기반 화면과 FastAPI API를 사용하며, AI 의미 분석은 별도 설정으로 선택할 수 있습니다.

## 로컬 실행

~~~sh
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
uvicorn server:app --host 127.0.0.1 --port 8000
~~~

브라우저에서 http://127.0.0.1:8000 을 엽니다. Ollama 분석을 사용할 때는 로컬 모델과 연결 설정이 필요합니다.

## 해석 범위

검색 결과는 자동 수집하지 않고 사용자가 직접 기록합니다. Search Content Lab의 규칙 점수와 모델 제안은 점검 보조 자료이며 검색 순위나 AI 인용을 예측하지 않습니다. 예시 화면의 기록은 가상 데이터입니다.

## 화면

### Search Content Lab · 예시 콘텐츠 점검

![Search Content Lab 예시 점검 화면](docs/images/search-content-lab-preview.png)

### AI Search Benchmark · 가상 기록

![AI Search Benchmark 가상 데이터 화면](docs/images/ai-search-benchmark-preview.png)

### Evidence Lab · 가상 문서 검색

![Evidence Lab 예시 화면](docs/images/evidence-lab-preview.png)

Evidence Lab의 기본 검색은 단어 일치 방식이며 AI 답변에는 서버 모델 설정과 사용자 동의가 필요합니다. 평가는 브라우저에 저장됩니다.
