const store = SearchExperiments;
const field = id => document.getElementById(id);
let state;
let active;
let series = [];
let observations = [];
const status = field("status");
const select = field("experiment");
const element = (tag, text, className) => {
  const node = document.createElement(tag);
  if (text !== undefined) node.textContent = text;
  if (className) node.className = className;
  return node;
};
const urlFor = (path, params) => path + "?" + new URLSearchParams(params).toString();
const outcomeLabel = { organic: "일반 노출", citation: "AI 출처 표시", absent: "확인 범위 내 미노출" };
function load() {
  try {
    state = store.read();
    observations = store.observations();
    return true;
  } catch {
    status.textContent = "브라우저 저장소를 읽지 못했습니다. 저장소 상태를 확인하세요.";
    return false;
  }
}
function renderSelection(preferred) {
  select.replaceChildren();
  for (const experiment of state.experiments) select.append(new Option(experiment.name, experiment.id));
  if (state.experiments.some(item => item.id === preferred)) select.value = preferred;
  render();
}
function render() {
  active = state.experiments.find(item => item.id === select.value);
  field("dashboard").hidden = !active;
  if (!active) {
    status.textContent = "실험을 먼저 만드세요.";
    return;
  }
  status.textContent = active.name + " · " + active.site;
  field("lab-link").href = urlFor("../search-content-lab/index.html", { experiment: active.id });
  field("benchmark-link").href = urlFor("../ai-search-benchmark/index.html", { experiment: active.id });
  const versions = field("versions");
  versions.replaceChildren();
  if (!active.versions.length) versions.append(element("p", "저장된 콘텐츠 버전이 없습니다.", "hint"));
  active.versions.forEach((version, index) => {
    const row = element("div", undefined, "entry");
    row.append(element("strong", "버전 " + (index + 1) + " · " + version.title));
    row.append(element("p", "저장일 " + version.created + (version.analysis ? " · AI 분석 포함" : " · AI 분석 없음")));
    const label = element("label", "사이트 반영일");
    const date = element("input");
    date.type = "date";
    date.value = version.publishedOn || "";
    label.append(date);
    date.addEventListener("change", () => {
      const old = version.publishedOn;
      version.publishedOn = date.value;
      try { store.write(state); status.textContent = "반영일을 저장했습니다."; renderComparisons(observations.filter(r => r.experimentId === active.id)); }
      catch { version.publishedOn = old; date.value = old || ""; status.textContent = "반영일을 저장하지 못했습니다."; }
    });
    const link = element("a", "이 버전의 관찰 기록");
    link.href = urlFor("../ai-search-benchmark/index.html", { experiment: active.id, version: version.id });
    row.append(label, link);
    const versionRates = store.rates(recordsForVersion(version.id));
    row.append(element("p", "연결 관찰 · 검색 " + versionRates.searchHits + "/" + versionRates.searchCount +
      " · AI 출처 " + versionRates.aiHits + "/" + versionRates.aiCount));
    const review = element("details");
    review.append(element("summary", "사람의 평가 기록"));
    const choices = {};
    for (const key of ["seo", "aeo", "geo"]) {
      const caption = element("label", key.toUpperCase());
      const choice = document.createElement("select");
      for (const [value, text] of [["", "미평가"], ["adequate", "양호"], ["needs_work", "보완 필요"], ["unclear", "판단 어려움"]]) choice.append(new Option(text, value));
      choice.value = version.review?.[key] || "";
      choices[key] = choice;
      caption.append(choice);
      review.append(caption);
    }
    const save = element("button", "평가 저장");
    save.type = "button";
    save.addEventListener("click", () => {
      const previous = version.review;
      version.review = Object.fromEntries(Object.entries(choices).map(([key, choice]) => [key, choice.value]));
      try { store.write(state); status.textContent = "사람의 평가를 저장했습니다."; render(); }
      catch { version.review = previous; status.textContent = "평가 저장에 실패했습니다."; }
    });
    review.append(save);
    if (version.analysis && version.review) {
      const checked = ["seo", "aeo", "geo"].filter(key => version.review[key]);
      const matching = checked.filter(key => version.review[key] === version.analysis[key]?.verdict);
      review.append(element("p", "AI와 사람의 평가 일치 " + matching.length + "/" + checked.length + "개"));
    }
    row.append(review);
    versions.append(row);
  });
  const records = observations.filter(record => record.experimentId === active.id);
  const rates = store.rates(records);
  const rateBox = field("rates");
  rateBox.replaceChildren();
  for (const [label, hits, count] of [["검색 노출률", rates.searchHits, rates.searchCount], ["AI 출처 표시율", rates.aiHits, rates.aiCount]]) {
    const row = element("div", undefined, "rate");
    row.append(element("span", label));
    const bar = element("div");
    const track = element("div", undefined, "track");
    const fill = element("div", undefined, "fill");
    fill.style.width = (count ? hits / count * 100 : 0) + "%";
    track.append(fill);
    bar.append(track, element("small", count ? hits + "/" + count + "건 · " + (hits / count * 100).toFixed(1) + "%" : "측정 없음"));
    row.append(bar);
    rateBox.append(row);
  }
  renderComparisons(records);
  const list = field("observations");
  list.replaceChildren();
  if (!records.length) list.append(element("p", "연결된 관찰 기록이 없습니다.", "hint"));
  [...records].sort((a, b) => b.date.localeCompare(a.date)).forEach(record => {
    const version = active.versions.findIndex(item => item.id === record.versionId);
    list.append(element("p", record.date + " · " + record.provider + " · " + record.query + " · " +
      (outcomeLabel[record.outcome] || "미분류") + (record.outcome === "organic" ? " " + record.rank + "위" : "") +
      (version >= 0 ? " · 버전 " + (version + 1) : " · 버전 미지정"), "entry"));
  });
  series = store.series(records).filter(rows => new Set(rows.map(row => row.date)).size >= 2);
  const seriesSelect = field("series");
  seriesSelect.replaceChildren();
  series.forEach((rows, index) => {
    const r = rows[0];
    seriesSelect.append(new Option(r.provider + " · " + r.query + " · " + r.region + " · " + r.scope, String(index)));
  });
  seriesSelect.disabled = !series.length;
  renderChart();
}
const verdictLabels = { adequate: "양호", needs_work: "보완 필요", unclear: "판단 어려움" };
const deltaText = value => value === null ? "비교 불가" : (value > 0 ? "+" : "") + value.toFixed(1) + "%p";
const rateText = value => value.count ? value.hits + "/" + value.count + " (" + (value.hits / value.count * 100).toFixed(1) + "%)" : "측정 없음";
function renderComparisons(records) {
  const before = field("before-version"), after = field("after-version");
  const oldBefore = before.value, oldAfter = after.value;
  const published = active.versions.filter(v => /^\d{4}-\d{2}-\d{2}$/.test(v.publishedOn || ""))
    .sort((a, b) => a.publishedOn.localeCompare(b.publishedOn));
  for (const select of [before, after]) {
    select.replaceChildren();
    published.forEach(v => select.append(new Option(v.title + " · " + v.publishedOn, v.id)));
    select.disabled = published.length < 2;
  }
  if (published.some(v => v.id === oldBefore) && published.some(v => v.id === oldAfter) && oldBefore !== oldAfter) {
    before.value = oldBefore; after.value = oldAfter;
  } else if (published.length >= 2) {
    before.value = published[published.length - 2].id;
    after.value = published[published.length - 1].id;
  }
  renderVersionComparison();
  const box = field("agreement");
  box.replaceChildren();
  const results = store.agreement(active.versions);
  for (const key of ["seo", "aeo", "geo"]) {
    const result = results[key];
    const details = element("details", undefined, "entry");
    details.append(element("summary", key.toUpperCase() + " · " + (result.count ? result.matches + "/" + result.count + " 일치" : "비교 평가 없음")));
    if (result.count) {
      details.append(element("p", "AI 평가 → 사람 평가", "hint"));
      for (const model of Object.keys(verdictLabels)) {
        details.append(element("p", verdictLabels[model] + " → " + Object.keys(verdictLabels).map(human =>
          verdictLabels[human] + " " + result.matrix[model][human]).join(" · ")));
      }
    }
    box.append(details);
  }
}
function selectedComparison() {
  return store.compareVersions(active, observations, field("before-version").value, field("after-version").value);
}
function renderVersionComparison() {
  const box = field("version-comparison");
  box.replaceChildren();
  if (!active || active.versions.filter(v => v.publishedOn).length < 2) {
    box.append(element("p", "반영일이 있는 버전 2개와 관찰 기록이 필요합니다.", "hint")); return;
  }
  const result = selectedComparison();
  if (result.error) { box.append(element("p", result.error, "hint")); return; }
  for (const [kind, label] of [["search", "일반 검색 노출"], ["ai", "AI 출처 표시"]]) {
    const t = result.totals[kind];
    box.append(element("p", label + " · " + rateText(t.before) + " → " + rateText(t.after) + " · " + deltaText(t.delta) + " · 동일 조건 " + t.groups + "개", "entry"));
  }
  for (const row of result.matched) {
    box.append(element("p", row.provider + " · " + row.query + " · " + row.target + " · " + row.region + " · " +
      row.session + " · " + row.scope + " · " + rateText(row.before) + " → " + rateText(row.after) + " · " + deltaText(row.delta), "hint"));
  }
  box.append(element("p", "제외 " + result.excluded + "건. 같은 날은 마지막 입력을 사용합니다. 표본 수는 다를 수 있으며 인과 효과를 입증하지 않습니다.", "hint"));
}
function recordsForVersion(versionId) {
  return observations.filter(record => record.experimentId === active.id && record.versionId === versionId);
}
function renderChart() {
  const chart = field("chart");
  chart.replaceChildren();
  const rows = series[Number(field("series").value)];
  if (!rows) {
    chart.append(element("p", "동일 조건의 서로 다른 날짜 기록이 2개 이상 필요합니다.", "hint"));
    return;
  }
  const byDay = new Map(rows.map(row => [row.date, row]));
  const points = [...byDay.values()].sort((a, b) => a.date.localeCompare(b.date));
  const ai = ["ChatGPT", "Gemini", "Perplexity"].includes(points[0].provider);
  const values = points.map(r => ai ? (r.outcome === "citation" ? 1 : r.outcome === "absent" ? 0 : null) : (r.outcome === "organic" ? Number(r.rank) : null));
  const max = ai ? 1 : Math.max(2, ...values.filter(value => value !== null));
  const ns = "http://www.w3.org/2000/svg";
  const svg = document.createElementNS(ns, "svg");
  svg.setAttribute("viewBox", "0 0 640 180");
  svg.setAttribute("role", "img");
  svg.setAttribute("aria-label", ai ? "AI 출처 표시 추세" : "일반 검색 순위 추세");
  const shape = (tag, attrs) => {
    const node = document.createElementNS(ns, tag);
    Object.entries(attrs).forEach(([key, value]) => node.setAttribute(key, value));
    svg.append(node);
    return node;
  };
  shape("path", { d: "M40 15 V150 H620", stroke: "#aabbd4", fill: "none" });
  const label = (text, x, y, anchor) => {
    const node = shape("text", { x, y, "text-anchor": anchor, "font-size": 11, fill: "#52627a" });
    node.textContent = text;
  };
  label(ai ? "표시" : "1위", 36, 22, "end");
  label(ai ? "없음" : max + "위", 36, 145, "end");
  label(points[0].date, 45, 168, "start");
  label(points[points.length - 1].date, 610, 168, "end");
  const start = Date.parse(points[0].date);
  const end = Date.parse(points[points.length - 1].date);
  let last = null;
  values.forEach((value, index) => {
    if (value === null) { last = null; return; }
    const x = 45 + (Date.parse(points[index].date) - start) / Math.max(1, end - start) * 565;
    const y = ai ? 145 - value * 125 : 20 + (value - 1) / (max - 1) * 125;
    if (last) shape("line", { x1: last.x, y1: last.y, x2: x, y2: y, stroke: "#2859c4", "stroke-width": 2 });
    shape("circle", { cx: x, cy: y, r: 5, fill: "#2859c4" });
    last = { x, y };
  });
  chart.append(svg);
  chart.append(element("p", ai ? "위쪽은 출처 표시, 아래쪽은 미노출입니다." : "위쪽이 높은 순위입니다. 순위가 없는 날은 선을 연결하지 않습니다.", "hint"));
  const table = element("ul");
  points.forEach(row => table.append(element("li", row.date + " · " + (outcomeLabel[row.outcome] || "미분류") + (row.outcome === "organic" ? " " + row.rank + "위" : ""))));
  chart.append(table);
}
field("create").addEventListener("submit", event => {
  event.preventDefault();
  if (!load()) return;
  const name = field("name").value.trim();
  const site = field("site").value.trim();
  try {
    const url = new URL(site);
    if (!name || !["http:", "https:"].includes(url.protocol)) throw new Error("input");
    const queries = [...new Set(field("queries").value.split(/\n|,/).map(value => value.trim()).filter(Boolean))];
    const experiment = store.createExperiment(name, site, queries);
    state.experiments.push(experiment);
    store.write(state);
    field("create").reset();
    renderSelection(experiment.id);
  } catch { status.textContent = "이름, 사이트 URL과 브라우저 저장 상태를 확인하세요."; }
});
field("Example-example").addEventListener("click", () => {
  field("name").value = "예시 서비스 GO 검색 노출";
  field("site").value = "https://example.org/";
  field("queries").value = "example-service\n예시 서비스 GO\n예시 서비스 AI 메뉴";
  status.textContent = "입력 예시를 채웠습니다. 실험 생성을 누르세요.";
});
field("backup").addEventListener("click", () => {
  if (!load()) return;
  const data = { format: "search-experiments-v1", exported: store.today(), experiments: state.experiments,
    observations: observations.filter(record => state.experiments.some(item => item.id === record.experimentId)) };
  const objectUrl = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: "application/json" }));
  const link = element("a");
  link.href = objectUrl;
  link.download = "search-experiments-backup.json";
  link.click();
  setTimeout(() => URL.revokeObjectURL(objectUrl), 1000);
});
field("restore").addEventListener("change", async event => {
  const file = event.target.files[0];
  if (!file) return;
  try {
    if (file.size > 5000000) throw new Error("size");
    const data = JSON.parse(await file.text());
    if (data.format !== "search-experiments-v1" || !Array.isArray(data.experiments) || !Array.isArray(data.observations)) throw new Error("format");
    const valid = data.experiments.every(e => e && typeof e.id === "string" && typeof e.name === "string" &&
      typeof e.site === "string" && Array.isArray(e.queries) && e.queries.every(q => typeof q === "string") &&
      Array.isArray(e.versions) && e.versions.every(v => v && typeof v.id === "string" && typeof v.title === "string" && typeof v.body === "string"));
    if (!valid || !load()) throw new Error("records");
    const previousState = JSON.stringify(state);
    const previousObservations = JSON.stringify(observations);
    let added = 0;
    for (const experiment of data.experiments) {
      const existing = state.experiments.find(item => item.id === experiment.id);
      if (!existing) { state.experiments.push(experiment); added++; }
      else for (const version of experiment.versions) {
        if (!existing.versions.some(item => item.id === version.id)) existing.versions.push(version);
      }
    }
    const seen = new Set(observations.map(record => JSON.stringify(record)));
    for (const record of data.observations) {
      if (!record || typeof record.date !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(record.date) ||
        typeof record.query !== "string" || typeof record.target !== "string" ||
        !["Google", "Naver", "ChatGPT", "Gemini", "Perplexity"].includes(record.provider) ||
        !["organic", "citation", "absent"].includes(record.outcome) ||
        (record.region !== undefined && typeof record.region !== "string") ||
        (record.scope !== undefined && typeof record.scope !== "string") ||
        !state.experiments.some(item => item.id === record.experimentId)) continue;
      const key = JSON.stringify(record);
      if (!seen.has(key)) { observations.push(record); seen.add(key); }
    }
    try {
      store.write(state);
      localStorage.setItem(store.observationsKey, JSON.stringify(observations));
    } catch (error) {
      state = JSON.parse(previousState);
      observations = JSON.parse(previousObservations);
      try { store.write(state); localStorage.setItem(store.observationsKey, previousObservations); } catch {}
      throw error;
    }
    renderSelection(select.value);
    status.textContent = "백업을 병합했습니다. 새 실험 " + added + "개.";
  } catch {
    status.textContent = "백업을 가져오지 못했습니다. 파일 형식과 저장 공간을 확인하세요.";
  } finally { event.target.value = ""; }
});
select.addEventListener("change", render);
field("series").addEventListener("change", renderChart);
for (const id of ["before-version", "after-version"]) field(id).addEventListener("change", renderVersionComparison);
field("report").addEventListener("click", () => {
  if (!active) return;
  const records = observations.filter(record => record.experimentId === active.id);
  const rates = store.rates(records);
  const lines = ["# " + active.name, "", "대상 " + active.site, "검색어 " + active.queries.join(", "),
    "", "## 관찰 집계", "검색 노출 " + rates.searchHits + "/" + rates.searchCount,
    "AI 출처 표시 " + rates.aiHits + "/" + rates.aiCount, "", "## 콘텐츠 버전"];
  active.versions.forEach((version, index) => {
    lines.push("", "### 버전 " + (index + 1) + " · " + version.title, "저장일 " + version.created,
      "사이트 반영일 " + (version.publishedOn || "미기록"), "설명 " + version.description,
      "질문 " + version.question, "", version.body);
    if (version.analysis) {
      lines.push("", "AI 분석 · " + version.analysis.model, version.analysis.summary);
      for (const key of ["seo", "aeo", "geo"]) {
        const finding = version.analysis[key];
        if (finding) lines.push(key.toUpperCase() + " · " + finding.verdict + " · " + finding.suggestion + " · " + (finding.evidence || "원문 발췌 없음"));
      }
    }
    if (version.review) lines.push("", "사람 평가 · " + ["seo", "aeo", "geo"].map(key => key.toUpperCase() + " " + (version.review[key] || "미평가")).join(" · "));
    const versionRates = store.rates(records.filter(record => record.versionId === version.id));
    lines.push("", "연결 관찰 · 검색 " + versionRates.searchHits + "/" + versionRates.searchCount +
      " · AI 출처 " + versionRates.aiHits + "/" + versionRates.aiCount);
  });
  const comparison = selectedComparison();
  lines.push("", "## 선택한 버전 전후 비교");
  if (comparison.error) lines.push(comparison.error);
  else {
    lines.push("이전 " + field("before-version").selectedOptions[0]?.textContent, "이후 " + field("after-version").selectedOptions[0]?.textContent);
    for (const kind of ["search", "ai"]) {
      const t = comparison.totals[kind];
      lines.push(kind + " · " + rateText(t.before) + " → " + rateText(t.after) + " · " + deltaText(t.delta));
    }
    for (const r of comparison.matched) lines.push("- " + r.provider + " · " + r.query + " · " + r.target + " · " + r.region + " · " + r.session + " · " + r.scope + " · " + rateText(r.before) + " → " + rateText(r.after));
    lines.push("제외 " + comparison.excluded + "건");
  }
  lines.push("", "## AI와 사람 평가 일치");
  const agreement = store.agreement(active.versions);
  for (const key of ["seo", "aeo", "geo"]) lines.push(key.toUpperCase() + " · " + agreement[key].matches + "/" + agreement[key].count);
  lines.push("", "## 검색 관찰");
  for (const record of [...records].sort((a, b) => a.date.localeCompare(b.date))) {
    const version = active.versions.findIndex(item => item.id === record.versionId);
    lines.push("- " + record.date + " · " + record.provider + " · " + record.query + " · " + record.target +
      " · " + (outcomeLabel[record.outcome] || "미분류") + (record.outcome === "organic" ? " " + record.rank + "위" : "") +
      " · " + (record.region || "지역 미기록") + " · " + (record.session || "환경 미기록") +
      " · " + (record.scope || "범위 미기록") + " · " + (version >= 0 ? "버전 " + (version + 1) : "버전 미지정") + " · " + (record.notes || ""));
  }
  lines.push("", "관찰은 수동 입력입니다. 표본과 측정 환경의 차이를 확인하세요. 순위 변화의 인과관계는 입증되지 않습니다.");
  const objectUrl = URL.createObjectURL(new Blob([lines.join("\n")], { type: "text/markdown;charset=utf-8" }));
  const link = element("a");
  link.href = objectUrl;
  link.download = "search-experiment-report.md";
  link.click();
  setTimeout(() => URL.revokeObjectURL(objectUrl), 1000);
});
if (load()) renderSelection(new URLSearchParams(location.search).get("experiment"));
window.addEventListener("pageshow", event => {
  if (event.persisted && load()) renderSelection(select.value);
});
