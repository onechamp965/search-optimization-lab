function evaluateContent({ title = "", description = "", question = "", body = "" }) {
  const clean = value => value.trim();
  const words = value => (value.toLowerCase().match(/[a-z0-9가-힣]{2,}/g) || []);
  const bodyWords = new Set(words(body));
  const questionWords = words(question).filter(word => !["어떻게", "무엇인가요", "있나요", "인가요", "하는", "있어"].includes(word));
  const groups = [
    { name: "SEO", checks: [
      [clean(title).length > 0, "페이지 제목이 있습니다.", "페이지 내용을 설명하는 제목을 넣으세요."],
      [clean(title).length >= 10 && clean(title).length <= 60, "제목이 실습 기준인 10~60자 범위입니다.", "제목을 구체적이고 간결하게 작성하세요. 실습 기준은 10~60자입니다."],
      [clean(description).length >= 20 && clean(description).length <= 160, "설명이 실습 기준인 20~160자 범위입니다.", "페이지 내용을 20~160자 정도로 요약해 보세요."],
      [words(title).some(word => bodyWords.has(word)), "제목과 본문에 공통 단어가 있습니다.", "제목의 핵심 단어가 본문에도 자연스럽게 등장하는지 확인하세요."]
    ]},
    { name: "AEO", checks: [
      [clean(question).length > 0, "대상 질문을 입력했습니다.", "사용자가 실제로 할 질문을 입력하세요."],
      [/[?？]|어떻게|무엇|뭐|인가요|있나요/.test(body), "본문에 질문 표현이 있습니다.", "질문을 소제목이나 문장으로 표현해 보세요."],
      [/^\s{0,3}#{1,6}\s+|^.{2,45}\n[=-]{3,}\s*$/m.test(body), "본문에 Markdown 제목이 있습니다.", "본문의 주요 부분에 # 또는 ## 제목을 붙여 보세요."],
      [questionWords.some(word => bodyWords.has(word)), "질문과 본문에 공통 단어가 있습니다.", "질문에 대한 직접적인 답을 본문 첫 부분에 넣어 보세요."]
    ]},
    { name: "GEO", checks: [
      [/https?:\/\/[^\s)]+/i.test(body), "본문에 출처 URL이 있습니다.", "검증 가능한 주장에 관련 출처 링크를 추가하세요."],
      [/출처|참고|자료|source|reference/i.test(body), "출처 또는 참고 표시가 있습니다.", "출처와 해당 근거가 무엇인지 표시하세요."],
      [/\d{4}[년.\/-]|확인일|업데이트|최종 수정/.test(body), "날짜 또는 갱신 표시가 있습니다.", "정보가 시점에 따라 달라진다면 확인일을 적으세요."],
      [clean(title).length > 0 && body.toLowerCase().includes(clean(title).toLowerCase()), "본문에 페이지 제목이 명시돼 있습니다.", "본문에 서비스나 주제의 이름을 명확히 설명하세요."]
    ]}
  ];
  const evidence = {
    SEO: [clean(title), clean(title), clean(description), words(title).find(word => bodyWords.has(word))],
    AEO: [clean(question), body.match(/[^\n.!?？]*[?？]|어떻게|무엇|인가요|있나요/)?.[0],
      body.match(/^\s{0,3}#{1,6}\s+[^\n]+/m)?.[0], questionWords.find(word => bodyWords.has(word))],
    GEO: [body.match(/https?:\/\/[^\s)]+/i)?.[0], body.match(/[^\n]*(?:출처|참고|자료|source|reference)[^\n]*/i)?.[0],
      body.match(/\d{4}[년.\/-][^\n]{0,15}|확인일|업데이트|최종 수정/)?.[0], clean(title)]
  };
  const labels = {
    SEO: ["제목 존재", "제목 길이", "설명 길이", "제목과 본문 단어"],
    AEO: ["대상 질문", "질문 표현", "Markdown 제목", "질문과 본문 단어"],
    GEO: ["출처 URL", "참고 표시", "날짜 표시", "본문의 제목"]
  };
  return groups.map(group => ({
    name: group.name,
    passed: group.checks.filter(check => check[0]).length,
    checks: group.checks.map(([passed, success, suggestion], index) => ({
      passed: Boolean(passed),
      label: labels[group.name][index],
      message: passed ? success : suggestion,
      evidence: passed ? (evidence[group.name][index] || "").slice(0, 100) : "",
      priority: (group.name === "SEO" && index === 0) || (group.name === "AEO" && index === 3) || (group.name === "GEO" && index === 0) ? 1 : index === 1 ? 3 : 2
    }))
  }));
}

function extractPageContent(html) {
  const template = document.createElement("template");
  template.innerHTML = html;
  const fragment = template.content;
  const title = fragment.querySelector("title")?.textContent.trim() || "";
  const description = fragment.querySelector('meta[name="description" i]')?.getAttribute("content") || "";
  fragment.querySelectorAll("script,style,nav,footer,header,iframe,svg,template").forEach(node => node.remove());
  const content = fragment.querySelector("main,article") || fragment.querySelector("body") || fragment;
  const blocks = [...content.querySelectorAll("h1,h2,h3,h4,h5,h6,p,li")];
  const body = blocks.length ? blocks.map(node => {
    const heading = /^H([1-6])$/.exec(node.tagName);
    const links = [...node.querySelectorAll("a[href]")].map(link => link.getAttribute("href")).filter(href => /^https?:\/\//i.test(href));
    return (heading ? "#".repeat(Number(heading[1])) + " " : "") + node.textContent.trim() + (links.length ? " " + links.join(" ") : "");
  }).join("\n") : content.textContent.trim();
  return { title, description, body };
}

if (typeof module !== "undefined" && module.exports) module.exports = { evaluateContent };

if (typeof document !== "undefined") {
  const form = document.querySelector("#analysis-form");
  const list = document.querySelector("#result-list");
  const status = document.querySelector("#status");
  const field = id => document.getElementById(id);
  const comparison = field("comparison-status");
  const baselineButton = field("baseline");
  const exportButton = field("export");
  const priorities = field("priority-list");
  let baseline = null;
  let current = null;
  let aiAnalysis = null;
  let aiReady = false;
  const content = () => Object.fromEntries(["title", "description", "question", "body"].map(id => [id, field(id).value]));
  const updateAiButton = () => {
    field("ai-run").disabled = !aiReady || !field("ai-consent").checked;
  };
  field("ai-consent").addEventListener("change", updateAiButton);
  if (["http:", "https:"].includes(location.protocol)) {
    fetch("/api/content_analysis").then(response => response.ok ? response.json() : null).then(result => {
      aiReady = Boolean(result?.configured);
      field("ai-status").textContent = aiReady
        ? (result.provider === "ollama" ? "로컬 Ollama 모델로 분석합니다." : "OpenAI API 사용료가 발생할 수 있습니다. 동의 후 요청하세요.")
        : "AI 연결이 비활성 상태입니다. 규칙 점검과 버전 저장은 사용할 수 있습니다.";
      field("ai-consent-text").textContent = result?.provider === "ollama" ? "콘텐츠를 로컬 Ollama에 보내는 데 동의합니다." : "콘텐츠를 OpenAI API에 보내는 데 동의합니다.";
      updateAiButton();
    }).catch(() => { field("ai-status").textContent = "AI 연결 상태를 확인할 수 없습니다."; });
  } else {
    field("ai-status").textContent = "AI 분석은 운영 API가 연결된 주소에서 사용할 수 있습니다.";
  }
  field("ai-run").addEventListener("click", async () => {
    if (!aiReady || !field("ai-consent").checked) return;
    const data = content();
    if (!data.body.trim() || data.body.length > 12000) {
      field("ai-status").textContent = "AI 분석 본문은 1~12,000자로 입력하세요.";
      return;
    }
    field("ai-run").disabled = true;
    aiAnalysis = null;
    field("ai-status").textContent = "AI 분석 중입니다.";
    field("ai-results").replaceChildren();
    try {
      const response = await fetch("/api/content_analysis", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...data, consent: true })
      });
      const result = await response.json();
      if (!response.ok || !result.analysis) throw new Error("analysis");
      if (JSON.stringify(data) !== JSON.stringify(content())) {
        field("ai-status").textContent = "입력이 변경되어 이전 분석을 적용하지 않았습니다.";
        return;
      }
      aiAnalysis = { ...result.analysis, model: result.model };
      field("ai-status").textContent = "모델 " + result.model + " 분석입니다. 제안과 원문 근거를 직접 확인하세요.";
      for (const key of ["seo", "aeo", "geo"]) {
        const section = document.createElement("div");
        section.className = "result";
        const heading = document.createElement("h3");
        const finding = aiAnalysis[key];
        const verdict = { adequate: "양호", needs_work: "보완 제안", unclear: "판단 어려움" }[finding.verdict] || "판단 어려움";
        heading.textContent = key.toUpperCase() + " · " + verdict;
        const suggestion = document.createElement("p");
        suggestion.textContent = finding.suggestion;
        const evidence = document.createElement("small");
        evidence.textContent = finding.evidence ? "원문 근거 · " + finding.evidence : "확인된 원문 발췌 없음";
        section.append(heading, suggestion, evidence);
        field("ai-results").append(section);
      }
      const summary = document.createElement("p");
      summary.textContent = aiAnalysis.summary;
      field("ai-results").prepend(summary);
    } catch {
      aiAnalysis = null;
      field("ai-status").textContent = "AI 분석에 실패했습니다. 규칙 점검은 계속 사용할 수 있습니다.";
    } finally {
      updateAiButton();
    }
  });
  const experimentSelect = field("version-experiment");
  try {
    const experiments = globalThis.SearchExperiments?.read().experiments || [];
    for (const experiment of experiments) {
      const option = document.createElement("option");
      option.value = experiment.id;
      option.textContent = experiment.name;
      experimentSelect.append(option);
    }
    const requested = new URLSearchParams(location.search).get("experiment");
    if (requested) experimentSelect.value = requested;
    field("save-version").disabled = !experimentSelect.value;
    if (!experimentSelect.value) field("version-status").textContent = "워크스페이스에서 실험을 먼저 만드세요.";
  } catch {
    field("save-version").disabled = true;
    field("version-status").textContent = "브라우저 실험 저장소를 읽지 못했습니다.";
  }
  experimentSelect.addEventListener("change", () => { field("save-version").disabled = !experimentSelect.value; });
  field("save-version").addEventListener("click", () => {
    try {
      const data = content();
      if (!data.title.trim() || !data.body.trim()) {
        field("version-status").textContent = "제목과 본문을 입력하세요.";
        return;
      }
      const store = globalThis.SearchExperiments;
      const state = store.read();
      const experiment = state.experiments.find(item => item.id === experimentSelect.value);
      if (!experiment) throw new Error("experiment");
      const version = store.createVersion(data, aiAnalysis);
      experiment.versions.push(version);
      store.write(state);
      field("version-status").textContent = "콘텐츠 버전 " + experiment.versions.length + "을 저장했습니다.";
    } catch {
      field("version-status").textContent = "버전을 저장하지 못했습니다. 브라우저 저장소를 확인하세요.";
    }
  });
  const invalidate = () => {
    current = null;
    aiAnalysis = null;
    field("ai-results").replaceChildren();
    list.replaceChildren();
    priorities.replaceChildren();
    const pending = document.createElement("li");
    pending.textContent = "다시 점검하면 제안이 표시됩니다.";
    priorities.append(pending);
    status.textContent = "내용을 점검한 뒤 결과를 확인하세요.";
    baselineButton.disabled = true;
    exportButton.disabled = true;
    comparison.textContent = baseline ? "기준 결과가 있습니다. 수정한 내용을 다시 점검하세요." : "점검 후 기준 결과를 저장할 수 있습니다.";
  };
  form.addEventListener("input", invalidate);
  form.addEventListener("submit", event => {
    event.preventDefault();
    const data = Object.fromEntries(["title", "description", "question", "body"].map(id => [id, field(id).value]));
    if (!Object.values(data).some(value => value.trim())) {
      list.replaceChildren();
      status.textContent = "점검할 콘텐츠를 먼저 입력하세요.";
      invalidate();
      return;
    }
    const results = evaluateContent(data);
    current = results;
    baselineButton.disabled = false;
    exportButton.disabled = false;
    if (baseline) {
      const totals = results.map((result, index) => {
        const difference = result.passed - baseline[index].passed;
        return result.name + " " + baseline[index].passed + "→" + result.passed + "/4 (" + (difference > 0 ? "+" : "") + difference + ")";
      }).join(" · ");
      const changed = results.flatMap((result, index) => result.checks.flatMap((check, checkIndex) => {
        const before = baseline[index].checks[checkIndex].passed;
        return before === check.passed ? [] : [result.name + " " + check.label + (check.passed ? " 충족" : " 미충족")];
      }));
      comparison.textContent = totals + " · " + (changed.length ? changed.join(", ") : "항목 변화 없음");
    } else {
      comparison.textContent = "현재 결과를 기준으로 저장하면 다음 점검과 비교할 수 있습니다.";
    }
    list.replaceChildren();
    priorities.replaceChildren();
    const suggestions = results.flatMap(result => result.checks.filter(check => !check.passed).map(check => ({ ...check, group: result.name })))
      .sort((a, b) => a.priority - b.priority);
    for (const suggestion of suggestions.slice(0, 5)) {
      const item = document.createElement("li");
      item.textContent = suggestion.group + " · " + suggestion.message;
      priorities.append(item);
    }
    if (!suggestions.length) {
      const item = document.createElement("li");
      item.textContent = "현재 규칙의 모든 항목을 충족했습니다.";
      priorities.append(item);
    }
    for (const result of results) {
      const section = document.createElement("section");
      section.className = "result";
      const heading = document.createElement("h3");
      heading.textContent = result.name + " · " + result.passed + "/4";
      const items = document.createElement("ul");
      for (const check of result.checks) {
        const item = document.createElement("li");
        item.textContent = (check.passed ? "충족 · " : "제안 · ") + check.message;
        if (check.evidence) {
          const evidence = document.createElement("small");
          evidence.textContent = "확인한 표현 · " + check.evidence;
          item.append(evidence);
        }
        items.append(item);
      }
      section.append(heading, items);
      list.append(section);
    }
    status.textContent = "점검을 마쳤습니다. 항목별 제안을 확인하세요.";
  });
  field("html-file").addEventListener("change", async event => {
    const file = event.target.files[0];
    if (!file) return;
    const notice = field("import-status");
    if (file.size > 1000000) {
      notice.textContent = "1MB 이하 HTML 파일을 선택하세요.";
      return;
    }
    try {
      const page = extractPageContent(await file.text());
      field("title").value = page.title.slice(0, 200);
      field("description").value = page.description.slice(0, 400);
      field("body").value = page.body.slice(0, 20000);
      invalidate();
      notice.textContent = page.body.length > 20000 ? "본문 앞 20,000자까지 가져왔습니다." : "가져왔습니다. 대상 질문을 입력한 뒤 점검하세요.";
    } catch {
      notice.textContent = "파일을 읽지 못했습니다. 다시 선택하세요.";
    }
  });
  field("example").addEventListener("click", () => {
    invalidate();
    field("title").value = "예시 서비스 GO 도우미 사용법";
    field("description").value = "예시 서비스 GO 도우미에서 질문으로 메뉴를 찾고 직접 이동하는 방법을 안내합니다.";
    field("question").value = "예시 서비스 메뉴는 어떻게 찾나요?";
    field("body").value = "# 예시 서비스 GO 도우미 사용법\n예시 서비스 메뉴는 웹 메뉴 찾기에서 질문을 입력해 찾습니다. 추천된 메뉴 번호를 확인한 뒤 예시 서비스 화면에서 직접 선택하세요.\n확인일 2026-12-27\n참고 https://example.org/";
    form.requestSubmit();
  });
  baselineButton.addEventListener("click", () => {
    if (!current) return;
    baseline = current;
    comparison.textContent = "기준 결과를 저장했습니다. 내용을 수정한 뒤 다시 점검하세요.";
  });
  exportButton.addEventListener("click", () => {
    if (!current) return;
    const lines = ["# Search Content Lab 점검 결과", "", "점검일 " + new Date().toLocaleDateString("ko-KR")];
    current.forEach((result, index) => {
      lines.push("", "## " + result.name + " " + result.passed + "/4");
      if (baseline) lines.push("기준 결과 " + baseline[index].passed + "/4");
      result.checks.forEach(check => {
        lines.push("- " + (check.passed ? "충족 · " : "제안 · ") + check.message);
        if (check.evidence) lines.push("  - 확인한 표현: " + check.evidence.replace(/\n/g, " "));
      });
    });
    lines.push("", "실습용 규칙 점검입니다. 실제 검색 순위와 AI 인용은 측정하지 않습니다.");
    const url = URL.createObjectURL(new Blob([lines.join("\n")], { type: "text/markdown;charset=utf-8" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = "search-content-report.md";
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  });
  form.addEventListener("reset", () => {
    baseline = null;
    invalidate();
    list.replaceChildren();
    status.textContent = "콘텐츠를 입력하고 점검을 실행하세요.";
  });
  if (new URLSearchParams(location.search).get("example") === "1") field("example").click();
}
