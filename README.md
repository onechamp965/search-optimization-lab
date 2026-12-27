# Search Optimization Lab

SEO·AEO·GEO 콘텐츠 점검, 검색 관찰 기록, 버전별 비교를 위한 세 가지 브라우저 도구입니다.

- **Search Content Lab** · 제목·설명·질문·본문의 규칙 점검과 근거 표시, 버전 저장 및 Markdown 내보내기
- **AI Search Benchmark** · Google·AI 검색 결과를 수동 기록하고 동일 조건을 비교
- **Search Experiments** · 콘텐츠 버전과 관찰을 연결하고 추세·평가 일치를 확인

## 실행
```sh
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
uvicorn server:app --host 127.0.0.1 --port 8000
```
브라우저에서 http://127.0.0.1:8000 을 엽니다. AI 분석은 기본 비활성입니다. 로컬 Ollama를 사용하려면 `AI_ANALYSIS_ENABLED=1 AI_PROVIDER=ollama OLLAMA_MODEL=qwen3.5:4b` 환경 변수를 지정해 실행하세요.

## 테스트
```sh
node --test apps/search-content-lab/lab.test.cjs apps/ai-search-benchmark/benchmark.test.cjs apps/search-experiments/store.test.cjs
python3 -m unittest discover -s tests -v
```

기록은 브라우저에 저장됩니다. 검색 결과를 자동 수집하지 않으며 점검 점수는 실제 순위를 보장하지 않습니다.

## 화면 미리보기

### Search Content Lab 예시 점검 화면

![Search Content Lab 예시 점검 화면](docs/images/search-content-lab-preview.png)

### AI Search Benchmark 가상 데이터 화면

![AI Search Benchmark 가상 데이터 화면](docs/images/ai-search-benchmark-preview.png)
