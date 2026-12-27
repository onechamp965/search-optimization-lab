(function (root) {
  const key = "search-experiments-v1";
  const observationsKey = "ai-search-benchmark-records-v1";
  const id = () => globalThis.crypto?.randomUUID?.() || Date.now().toString(36) + Math.random().toString(36).slice(2);
  const today = () => {
    const date = new Date();
    return [date.getFullYear(), String(date.getMonth() + 1).padStart(2, "0"), String(date.getDate()).padStart(2, "0")].join("-");
  };
  function read() {
    const value = JSON.parse(localStorage.getItem(key) || '{"experiments":[]}');
    if (!Array.isArray(value.experiments)) throw new Error("invalid workspace");
    return value;
  }
  function write(value) { localStorage.setItem(key, JSON.stringify(value)); }
  function observations() {
    const value = JSON.parse(localStorage.getItem(observationsKey) || "[]");
    return Array.isArray(value) ? value : [];
  }
  function createExperiment(name, site, queries) {
    return { id: id(), name, site, queries, created: today(), versions: [] };
  }
  function createVersion(content, analysis = null) {
    return { id: id(), created: today(), publishedOn: "", ...content, analysis };
  }
  function series(records) {
    const groups = new Map();
    for (const record of records) {
      if (typeof record.query !== "string" || typeof record.target !== "string" || typeof record.date !== "string" ||
          typeof record.region !== "string" || typeof record.scope !== "string" ||
          !record.region.trim() || !record.scope.trim() || !["signed-in", "signed-out"].includes(record.session)) continue;
      const key = JSON.stringify([record.query?.trim().toLowerCase(), record.provider, record.target, record.region.trim().toLowerCase(), record.session, record.scope.trim().toLowerCase()]);
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key).push(record);
    }
    return [...groups.values()].map(rows => rows.sort((a, b) => a.date.localeCompare(b.date)));
  }
  function rates(records) {
    const search = records.filter(r => ["Google", "Naver"].includes(r.provider) && ["organic", "absent"].includes(r.outcome));
    const ai = records.filter(r => ["ChatGPT", "Gemini", "Perplexity"].includes(r.provider) && ["citation", "absent"].includes(r.outcome));
    return {
      searchCount: search.length, searchHits: search.filter(r => r.outcome === "organic").length,
      aiCount: ai.length, aiHits: ai.filter(r => r.outcome === "citation").length
    };
  }
  function compareVersions(experiment, records, beforeId, afterId) {
    const before = experiment.versions.find(version => version.id === beforeId);
    const after = experiment.versions.find(version => version.id === afterId);
    if (!before?.publishedOn || !after?.publishedOn || before.publishedOn >= after.publishedOn) {
      return { error: "반영일이 있는 서로 다른 두 버전을 시간순으로 선택하세요." };
    }
    if (experiment.versions.some(v => v.publishedOn > before.publishedOn && v.publishedOn < after.publishedOn)) {
      return { error: "중간에 반영된 버전이 있습니다. 연속된 버전을 선택하세요." };
    }
    const next = experiment.versions.map(v => v.publishedOn).filter(d => d && d > after.publishedOn).sort()[0];
    const groups = new Map();
    let excluded = 0;
    for (const record of records) {
      if (record.experimentId !== experiment.id || ![beforeId, afterId].includes(record.versionId)) continue;
      const isBefore = record.versionId === beforeId;
      const inWindow = isBefore ? record.date >= before.publishedOn && record.date < after.publishedOn
        : record.date >= after.publishedOn && (!next || record.date < next);
      const kind = ["Google", "Naver"].includes(record.provider) ? "search"
        : ["ChatGPT", "Gemini", "Perplexity"].includes(record.provider) ? "ai" : "";
      const validOutcome = kind === "search" ? ["organic", "absent"].includes(record.outcome) : ["citation", "absent"].includes(record.outcome);
      if (!inWindow || !kind || !validOutcome || typeof record.query !== "string" || typeof record.target !== "string" ||
          typeof record.region !== "string" || !record.region.trim() || typeof record.scope !== "string" ||
          !record.scope.trim() || !["signed-in", "signed-out"].includes(record.session) || !/^\d{4}-\d{2}-\d{2}$/.test(record.date)) {
        excluded++; continue;
      }
      const key = JSON.stringify([record.query.trim().toLowerCase(), record.provider, record.target,
        record.region.trim().toLowerCase(), record.session, record.scope.trim().toLowerCase()]);
      if (!groups.has(key)) groups.set(key, { kind, query: record.query, provider: record.provider, target: record.target,
        region: record.region, session: record.session, scope: record.scope, before: new Map(), after: new Map() });
      const days = groups.get(key)[isBefore ? "before" : "after"];
      if (days.has(record.date)) excluded++;
      days.set(record.date, record.outcome !== "absent");
    }
    const matched = [];
    for (const group of groups.values()) {
      if (!group.before.size || !group.after.size) { excluded += group.before.size + group.after.size; continue; }
      const count = values => ({ count: values.size, hits: [...values.values()].filter(Boolean).length });
      const first = count(group.before), second = count(group.after);
      matched.push({ kind: group.kind, query: group.query, provider: group.provider, target: group.target,
        region: group.region, session: group.session, scope: group.scope, before: first, after: second,
        delta: (second.hits / second.count - first.hits / first.count) * 100 });
    }
    const totals = {};
    for (const kind of ["search", "ai"]) {
      const rows = matched.filter(row => row.kind === kind);
      const sum = side => rows.reduce((acc, row) => ({ hits: acc.hits + row[side].hits, count: acc.count + row[side].count }), { hits: 0, count: 0 });
      const first = sum("before"), second = sum("after");
      totals[kind] = { groups: rows.length, before: first, after: second,
        delta: first.count && second.count ? (second.hits / second.count - first.hits / first.count) * 100 : null };
    }
    return { matched, totals, excluded };
  }
  function agreement(versions) {
    const result = {};
    const labels = ["adequate", "needs_work", "unclear"];
    for (const key of ["seo", "aeo", "geo"]) {
      const matrix = Object.fromEntries(labels.map(label => [label, Object.fromEntries(labels.map(other => [other, 0]))]));
      let count = 0, matches = 0;
      for (const version of versions) {
        const model = version.analysis?.[key]?.verdict, human = version.review?.[key];
        if (!labels.includes(model) || !labels.includes(human)) continue;
        matrix[model][human]++;
        count++;
        if (model === human) matches++;
      }
      result[key] = { count, matches, matrix };
    }
    return result;
  }
  const api = { key, observationsKey, id, today, read, write, observations, createExperiment, createVersion, series, rates, compareVersions, agreement };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.SearchExperiments = api;
})(globalThis);
