const providers = ["Google", "Naver", "ChatGPT", "Gemini", "Perplexity"];
const outcomes = { organic: "일반 검색 노출", citation: "AI 출처 표시", absent: "확인 범위 내 미노출" };
const storageKey = "ai-search-benchmark-records-v1";

function summarizeRecords(records) {
  return {
    total: records.length,
    organic: records.filter(record => record.outcome === "organic").length,
    citation: records.filter(record => record.outcome === "citation").length,
    absent: records.filter(record => record.outcome === "absent").length
  };
}

function normalizeRecord(record) {
  if (!record || typeof record !== "object") return null;
  const text = (value, limit) => typeof value === "string" ? value.trim().slice(0, limit) : "";
  const query = text(record.query, 250);
  const target = text(record.target, 2000);
  const date = text(record.date, 10);
  if (!query || !providers.includes(record.provider) || !Object.hasOwn(outcomes, record.outcome)) return null;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !Number.isFinite(Date.parse(date)) || new Date(date).toISOString().slice(0, 10) !== date) return null;
  try {
    const url = new URL(target);
    if (!["http:", "https:"].includes(url.protocol)) return null;
  } catch { return null; }
  const rank = Number(record.rank);
  if (record.outcome === "organic" && (!Number.isInteger(rank) || rank < 1 || rank > 1000)) return null;
  return {
    query, target, provider: record.provider, date, outcome: record.outcome,
    rank: record.outcome === "organic" ? rank : null, notes: text(record.notes, 1000),
    region: text(record.region, 80), session: ["signed-in", "signed-out", "unknown"].includes(record.session) ? record.session : "",
    scope: text(record.scope, 80), experimentId: text(record.experimentId, 100), versionId: text(record.versionId, 100)
  };
}

function comparableTrends(records) {
  const groups = new Map();
  for (const raw of records) {
    const record = normalizeRecord(raw);
    if (!record || !record.region || !record.scope || !["signed-in", "signed-out"].includes(record.session)) continue;
    const url = new URL(record.target);
    url.hash = "";
    const key = JSON.stringify([record.query.toLowerCase().replace(/\s+/g, " "), record.provider, url.href, record.region.toLowerCase(), record.session, record.scope.toLowerCase()]);
    if (!groups.has(key)) groups.set(key, new Map());
    groups.get(key).set(record.date, record);
  }
  return [...groups.values()].filter(days => days.size > 1).map(days => {
    const ordered = [...days.values()].sort((a, b) => a.date.localeCompare(b.date));
    const previous = ordered[ordered.length - 2];
    const latest = ordered[ordered.length - 1];
    const rankChange = previous.outcome === "organic" && latest.outcome === "organic" ? previous.rank - latest.rank : null;
    return { previous, latest, days: ordered.length, rankChange };
  });
}
if (typeof module !== "undefined" && module.exports) module.exports = { summarizeRecords, normalizeRecord, comparableTrends };

if (typeof document !== "undefined") {
  const field = id => document.getElementById(id);
  const form = field("record-form");
  const message = field("message");
  const demo = new URLSearchParams(location.search).get("demo") === "1";
  const experimentSelect = field("linked-experiment");
  const versionSelect = field("linked-version");
  let experiments = [];
  try { experiments = globalThis.SearchExperiments?.read().experiments || []; } catch {}
  if (!demo) {
    for (const experiment of experiments) {
      const option = document.createElement("option");
      option.value = experiment.id;
      option.textContent = experiment.name;
      experimentSelect.append(option);
    }
    const params = new URLSearchParams(location.search);
    experimentSelect.value = experiments.some(item => item.id === params.get("experiment")) ? params.get("experiment") : "";
    const syncExperiment = () => {
      versionSelect.replaceChildren(new Option("버전 미지정", ""));
      const experiment = experiments.find(item => item.id === experimentSelect.value);
      if (!experiment) return;
      field("target").value = experiment.site;
      if (!field("query").value) field("query").value = experiment.queries[0] || "";
      experiment.versions.forEach((version, index) => versionSelect.append(new Option("버전 " + (index + 1) + " · " + version.title, version.id)));
    };
    experimentSelect.addEventListener("change", syncExperiment);
    syncExperiment();
    const requestedVersion = params.get("version");
    if ([...versionSelect.options].some(option => option.value === requestedVersion)) versionSelect.value = requestedVersion;
  } else {
    experimentSelect.disabled = true;
    versionSelect.disabled = true;
  }
  let records = [];
  let storageAvailable = true;
  if (demo) {
    field("demo-notice").hidden = false;
    records = [
      { query: "예시 서비스 사용법", provider: "Google", date: "2026-12-20", target: "https://example.org/", outcome: "organic", rank: 4, region: "서울", session: "signed-out", scope: "상위 10개", notes: "가상의 일반 검색 결과" },
      { query: "예시 서비스 사용법", provider: "Google", date: "2026-12-27", target: "https://example.org/", outcome: "organic", rank: 2, region: "서울", session: "signed-out", scope: "상위 10개", notes: "가상의 일반 검색 결과" },
      { query: "예시 서비스 사용법", provider: "Perplexity", date: "2026-12-27", target: "https://example.org/", outcome: "citation", rank: null, notes: "가상의 AI 출처 표시" },
      { query: "예시 서비스 사용법", provider: "Gemini", date: "2026-12-27", target: "https://example.org/", outcome: "absent", rank: null, notes: "가상의 미노출 관찰" }
    ];
  } else try {
    const saved = JSON.parse(localStorage.getItem(storageKey) || "[]");
    if (Array.isArray(saved)) records = saved.map(normalizeRecord).filter(Boolean);
  } catch {
    storageAvailable = false;
  }
  const persist = () => {
    if (demo) return;
    try {
      localStorage.setItem(storageKey, JSON.stringify(records));
      storageAvailable = true;
    } catch {
      storageAvailable = false;
    }
  };
  const localDate = () => {
    const date = new Date();
    return [date.getFullYear(), String(date.getMonth() + 1).padStart(2, "0"), String(date.getDate()).padStart(2, "0")].join("-");
  };
  field("date").value = localDate();
  const syncOutcome = () => {
    const organic = field("outcome").value === "organic";
    field("rank-field").hidden = !organic;
    field("rank").required = organic;
    field("rank").disabled = !organic;
  };
  field("outcome").addEventListener("change", syncOutcome);
  syncOutcome();

  function render() {
    const totals = summarizeRecords(records);
    const metrics = field("metrics");
    metrics.replaceChildren();
    for (const [label, value] of [["전체 기록", totals.total], ["일반 노출", totals.organic], ["AI 출처", totals.citation]]) {
      const card = document.createElement("div");
      card.className = "metric";
      const number = document.createElement("strong");
      number.textContent = value;
      const caption = document.createElement("span");
      caption.textContent = label;
      card.append(number, caption);
      metrics.append(card);
    }
    const breakdown = field("breakdown");
    breakdown.replaceChildren();
    for (const provider of providers) {
      const entries = records.filter(record => record.provider === provider);
      if (!entries.length) continue;
      const counts = summarizeRecords(entries);
      const row = document.createElement("p");
      row.textContent = provider + " · 일반 " + counts.organic + " · AI 출처 " + counts.citation + " · 미노출 " + counts.absent;
      breakdown.append(row);
    }
    const trendList = field("trend-list");
    trendList.replaceChildren();
    const trends = comparableTrends(records);
    if (!trends.length) {
      const empty = document.createElement("p");
      empty.className = "hint";
      empty.textContent = "비교 가능한 기록이 없습니다. 같은 조건으로 다른 날짜에 2회 이상 기록하세요.";
      trendList.append(empty);
    }
    for (const { previous, latest, days, rankChange } of trends) {
      const row = document.createElement("div");
      row.className = "trend";
      const title = document.createElement("strong");
      title.textContent = latest.provider + " · " + latest.query;
      const detail = document.createElement("p");
      detail.textContent = previous.date + " → " + latest.date + " · " + outcomes[previous.outcome] + " → " + outcomes[latest.outcome];
      const context = document.createElement("p");
      const change = rankChange === null ? "" : " · " + (rankChange > 0 ? rankChange + "위 상승" : rankChange < 0 ? -rankChange + "위 하락" : "순위 동일");
      context.textContent = latest.target + " · " + latest.region + " · " + (latest.session === "signed-in" ? "로그인" : "로그아웃") + " · " + latest.scope + " · " + days + "일 기록" + change;
      row.append(title, detail, context);
      trendList.append(row);
    }
    const container = field("records");
    container.replaceChildren();
    const filter = field("filter").value.trim().toLowerCase();
    const visible = records.map((record, index) => ({ record, index }))
      .filter(({ record }) => record.query.toLowerCase().includes(filter))
      .sort((a, b) => b.record.date.localeCompare(a.record.date) || b.index - a.index);
    if (!visible.length) {
      const empty = document.createElement("p");
      empty.className = "hint";
      empty.textContent = records.length ? "필터에 맞는 기록이 없습니다." : "아직 관찰 기록이 없습니다.";
      container.append(empty);
    }
    for (const { record, index } of visible) {
      const item = document.createElement("article");
      item.className = "record";
      const title = document.createElement("h3");
      title.textContent = record.provider + " · " + record.query;
      const detail = document.createElement("p");
      detail.textContent = record.date + " · " + outcomes[record.outcome] + (record.outcome === "organic" ? " " + record.rank + "위" : "");
      if (record.experimentId) {
        const experiment = experiments.find(item => item.id === record.experimentId);
        const versionIndex = experiment?.versions.findIndex(item => item.id === record.versionId) ?? -1;
        detail.textContent += " · " + (experiment?.name || "연결된 실험") + (versionIndex >= 0 ? " 버전 " + (versionIndex + 1) : "");
      }
      const target = document.createElement("p");
      target.textContent = record.target;
      item.append(title, detail, target);
      if (record.notes) {
        const note = document.createElement("p");
        note.textContent = record.notes;
        item.append(note);
      }
      const remove = document.createElement("button");
      remove.type = "button";
      remove.className = "delete";
      remove.textContent = "기록 삭제";
      remove.addEventListener("click", () => {
        records.splice(index, 1);
        persist();
        render();
        message.textContent = "기록을 삭제했습니다.";
      });
      item.append(remove);
      container.append(item);
    }
    field("download").disabled = !records.length;
  }

  form.addEventListener("submit", event => {
    event.preventDefault();
    const query = field("query").value.trim();
    const target = field("target").value.trim();
    if (!query || !target) {
      message.textContent = "검색어와 대상 URL을 입력하세요.";
      return;
    }
    const outcome = field("outcome").value;
    const rank = Number(field("rank").value);
    if (outcome === "organic" && (!Number.isInteger(rank) || rank < 1 || rank > 1000)) return;
    const record = normalizeRecord({
      query, target, provider: field("provider").value, date: field("date").value,
      outcome, rank: outcome === "organic" ? rank : null, notes: field("notes").value.trim(),
      region: field("region").value, session: field("session").value, scope: field("scope").value,
      experimentId: demo ? "" : experimentSelect.value, versionId: demo ? "" : versionSelect.value
    });
    if (!record) {
      message.textContent = "날짜, URL과 순위를 확인하세요.";
      return;
    }
    records.push(record);
    persist();
    render();
    message.textContent = demo ? "예시 화면에만 기록했습니다." : storageAvailable ? "브라우저에 기록을 저장했습니다." : "브라우저 저장이 불가능해 현재 화면에만 보관합니다. JSON으로 내보내세요.";
    field("notes").value = "";
  });
  field("filter").addEventListener("input", render);
  field("import").addEventListener("change", async event => {
    const file = event.target.files[0];
    if (!file) return;
    try {
      if (file.size > 2000000) throw new Error("size");
      const data = JSON.parse(await file.text());
      if (!Array.isArray(data) || data.length > 5000) throw new Error("format");
      const incoming = data.map(normalizeRecord);
      const seen = new Set(records.map(record => JSON.stringify(normalizeRecord(record))));
      let added = 0;
      for (const record of incoming) {
        if (!record) continue;
        const key = JSON.stringify(record);
        if (seen.has(key)) continue;
        seen.add(key);
        records.push(record);
        added++;
      }
      persist();
      render();
      message.textContent = added + "개 추가, " + incoming.filter(item => !item).length + "개 형식 오류. 중복은 건너뛰었습니다." + (!demo && !storageAvailable ? " 브라우저 저장에 실패했습니다." : "");
    } catch {
      message.textContent = "2MB 이하의 JSON 기록 배열을 선택하세요.";
    } finally {
      event.target.value = "";
    }
  });
  field("download").addEventListener("click", () => {
    const url = URL.createObjectURL(new Blob([JSON.stringify(records, null, 2)], { type: "application/json" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = "ai-search-benchmark.json";
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  });
  render();
  if (!storageAvailable) message.textContent = "브라우저 저장소를 읽지 못했습니다. 내보내기로 기록을 보관하세요.";
}
