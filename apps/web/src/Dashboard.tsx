import React from "react";

type Finding = { id: string; title: string; severity: string; category: string; source: string; explanation: string; evidence: string; recommendation: string };
type Job = { id: string; projectPath: string; status: string; createdAt: string; error?: string; summary?: Record<string, number>; report?: { detected: { framework?: string; packageManager: string }; summary: Record<string, number>; warnings?: string[]; findings: Finding[] } };
const active = (job?: Job) => !!job && ["queued", "running"].includes(job.status);
const name = (path: string) => path.split(/[\\/]/).filter(Boolean).pop() ?? path;

export default function Dashboard() {
  const [path, setPath] = React.useState("");
  const [key, setKey] = React.useState("");
  const [keyInput, setKeyInput] = React.useState("");
  const [settings, setSettings] = React.useState(false);
  const [jobs, setJobs] = React.useState<Job[]>([]);
  const [job, setJob] = React.useState<Job>();
  const [offset, setOffset] = React.useState(0);
  const [total, setTotal] = React.useState(0);
  const [error, setError] = React.useState("");
  const [loading, setLoading] = React.useState(false);
  const [busy, setBusy] = React.useState(false);
  const [severity, setSeverity] = React.useState("all");
  const [query, setQuery] = React.useState("");
  const [polling, setPolling] = React.useState(true);
  const selectedId = React.useRef<string>();
  const request = React.useCallback(async (suffix: string, options?: RequestInit) => {
    const response = await fetch(`/api/v1/analyses${suffix}`, { ...options, headers: { "content-type": "application/json", ...(key ? { authorization: `Bearer ${key}` } : {}), ...options?.headers } });
    const body = await response.json();
    if (!response.ok) throw new Error(body.error?.message ?? "The request could not be completed");
    return body;
  }, [key]);
  const refresh = React.useCallback(async () => {
    const body = await request(`?limit=10&offset=${offset}`);
    setJobs(body.data); setTotal(body.total);
  }, [request, offset]);
  React.useEffect(() => { let alive = true; setLoading(true); request(`?limit=10&offset=${offset}`).then(body => { if (alive) { setJobs(body.data); setTotal(body.total); setError(""); } }).catch(e => { if (alive) setError(e.message); }).finally(() => { if (alive) setLoading(false); }); return () => { alive = false; }; }, [request, offset]);
  React.useEffect(() => {
    if (!active(job) || !polling) return;
    const id = job!.id;
    let alive = true;
    const timer = setTimeout(async () => {
      try {
        const body = await request(`/${id}`);
        if (alive && selectedId.current === id) { setJob(body.data); await refresh(); }
      } catch (e) { if (alive) { setError(e instanceof Error ? e.message : "Connection lost"); setPolling(false); } }
    }, 1200);
    return () => { alive = false; clearTimeout(timer); };
  }, [job, request, refresh, polling]);
  function select(value: Job) { selectedId.current = value.id; setJob(value); setSeverity("all"); setQuery(""); setPolling(true); }
  async function open(id: string) {
    selectedId.current = id; setError("");
    try { const body = await request(`/${id}`); if (selectedId.current === id) select(body.data); }
    catch (e) { setError(e instanceof Error ? e.message : "Could not load report"); }
  }
  async function action(suffix: string, body?: object) {
    setBusy(true); setError("");
    try { const result = await request(suffix, { method: "POST", ...(body ? { body: JSON.stringify(body) } : {}) }); select(result.data); await refresh(); }
    catch (e) { setError(e instanceof Error ? e.message : "Request failed"); }
    finally { setBusy(false); }
  }
  const findings = job?.report?.findings ?? [];
  const filtered = findings.filter(f => (severity === "all" || f.severity === severity) && `${f.title} ${f.source} ${f.category}`.toLowerCase().includes(query.toLowerCase()));
  const summary = job?.report?.summary;
  function download() {
    const url = URL.createObjectURL(new Blob([JSON.stringify(job, null, 2)], { type: "application/json" }));
    const link = document.createElement("a"); link.href = url; link.download = `repopulse-${job!.id}.json`; link.click(); URL.revokeObjectURL(url);
  }
  return <div className="shell">
    <aside className="sidebar"><a className="brand" href="#"><span className="brand-icon">↗</span> RepoPulse<span className="beta">MVP</span></a><p className="nav-label">WORKSPACE</p><a className="nav-item selected" href="#">◉ <span>Project health</span></a><div className="sidebar-bottom"><span className="status-dot"/> Local workspace<p>Your code. A clearer picture.</p><button className="text-button" onClick={() => setSettings(!settings)}>⚙ Connection settings</button></div></aside>
    <main className="workspace"><header className="topbar"><span>Workspace <span className="muted">/ Project health</span></span><button className="secondary" onClick={() => setSettings(!settings)}>Connection {key ? "· Key set" : "· Local"}</button></header>
      <div className="content"><div className="page-heading"><div><p className="eyebrow">CODEBASE INTELLIGENCE</p><h1>A healthier project starts here.</h1><p className="muted">Find risks, understand the evidence, and decide what to improve next.</p></div><span className="outline-pill">JS / TS projects</span></div>
      {settings && <section className="panel settings"><h2>API connection</h2><p className="muted">Enter your backend API key if authentication is enabled. The key stays in memory for this tab.</p><form onSubmit={e => { e.preventDefault(); setKey(keyInput); setError(""); setSettings(false); setPolling(true); }}><label htmlFor="api-key">API key</label><div className="input-row"><input id="api-key" type="password" autoComplete="off" value={keyInput} onChange={e => setKeyInput(e.target.value)} placeholder="Optional for local development"/><button>Apply connection</button></div></form></section>}
      {error && <div className="error-banner" role="alert">{error}<button className="text-button" onClick={() => { setPolling(true); (job ? open(job.id) : refresh()).catch(e => setError(e.message)); }}>Reconnect</button></div>}
      <section className="panel scan-panel"><div className="section-heading"><div><h2>Analyze a project</h2><p className="muted">Start with the root folder containing your package.json.</p></div><span className="step-number">01</span></div><form onSubmit={e => { e.preventDefault(); action("", { projectPath: path.trim() }); }}><label htmlFor="project-path">Project folder</label><div className="input-row"><input id="project-path" required value={path} onChange={e => setPath(e.target.value)} placeholder="C:/projects/my-app"/><button disabled={busy || !path.trim()}>{busy ? "Working…" : "Run analysis ↗"}</button></div></form><p className="fine-print">Scans a folder on the API server. Dependency names and resolved versions are sent to the public npm registry.</p></section>
      <div className="dashboard-grid"><section className="panel history"><div className="section-heading"><h2>Scan history <span className="count">{total}</span></h2><button aria-label="Refresh scan history" className="text-button" onClick={() => refresh().catch(e => setError(e.message))}>↻</button></div>{loading ? <p className="muted">Loading history…</p> : jobs.length ? jobs.map(item => <button key={item.id} className={`history-item ${job?.id === item.id ? "current" : ""}`} onClick={() => open(item.id)}><div><strong>{name(item.projectPath)}</strong><span className={`badge ${item.status}`}>{item.status}</span></div><small>{new Date(item.createdAt).toLocaleString()}</small></button>) : <div className="empty-small">No scans yet.<p>Run your first analysis above.</p></div>}<div className="pagination"><button className="text-button" disabled={offset === 0} onClick={() => setOffset(Math.max(0, offset - 10))}>← Previous</button><button className="text-button" disabled={offset + 10 >= total} onClick={() => setOffset(offset + 10)}>Next →</button></div></section>
      <section className="report-area">{!job ? <div className="panel empty-report"><span className="empty-icon">⌁</span><h2>Your next improvement, with evidence.</h2><p className="muted">Run an analysis or open a saved scan to explore findings and suggested actions.</p><div className="capabilities"><span>Dependency health</span><span>Security advisories</span><span>Source checks</span></div></div> : <>
        <div className="report-heading"><div><p className="eyebrow">ANALYSIS REPORT</p><h2>{name(job.projectPath)}</h2><p className="path-text">{job.projectPath}</p></div><span className={`badge ${job.status}`}>{job.status}</span></div>
        {active(job) && <div className="panel progress" role="status"><span className="spinner"/><div><strong>{job.status === "queued" ? "Waiting for a worker" : "Inspecting your project"}</strong><p className="muted">Collecting evidence and checking dependencies…</p></div><button className="secondary" disabled={busy} onClick={() => action(`/${job.id}/cancel`)}>Cancel</button></div>}
        {["failed", "cancelled"].includes(job.status) && <div className="panel"><h3>{job.status === "failed" ? "The scan could not complete" : "Scan cancelled"}</h3><p className="muted">{job.error ?? "You can start a new attempt."}</p><button disabled={busy} onClick={() => action(`/${job.id}/retry`)}>Retry analysis ↗</button></div>}
        {job.report && <><div className="report-meta"><span>{job.report.detected.framework ?? "JavaScript / TypeScript"}</span><span>{job.report.detected.packageManager}</span><button className="text-button" onClick={download}>Export JSON ↓</button></div><div className="stats">{["total", "high", "medium", "low"].map(level => <div className={`stat ${level}`} key={level}><span>{level === "total" ? "Total findings" : `${level} priority`}</span><strong>{summary?.[level] ?? 0}</strong></div>)}</div>{!!job.report.warnings?.length && <details className="panel coverage"><summary>Coverage notes · {job.report.warnings.length}</summary>{job.report.warnings.map(text => <p key={text}>{text}</p>)}</details>}<div className="filter-bar"><label className="sr-only" htmlFor="search">Search findings</label><input id="search" placeholder="Search findings…" value={query} onChange={e => setQuery(e.target.value)}/><label className="sr-only" htmlFor="severity">Priority</label><select id="severity" value={severity} onChange={e => setSeverity(e.target.value)}><option value="all">All priorities</option>{["high", "medium", "low"].map(level => <option key={level}>{level}</option>)}</select></div><p className="fine-print">Showing {filtered.length} of {findings.length} findings. A scan is limited to its supported checks.</p>{filtered.map(f => <article className="panel finding" key={f.id}><div className="finding-tags"><span className={`badge ${f.severity}`}>{f.severity}</span><span>{f.category}</span></div><h3>{f.title}</h3><p className="muted">{f.explanation}</p><details><summary>View evidence <span className="source">{f.source}</span></summary><pre>{f.evidence}</pre></details><div className="recommendation"><span>↗ SUGGESTED ACTION</span><p>{f.recommendation}</p></div></article>)}{!filtered.length && <div className="panel empty-small">{findings.length ? "No findings match these filters." : "No findings from the completed checks. Review coverage before drawing conclusions."}</div>}</>}
      </>}</section></div><footer>RepoPulse <span>Evidence first. Better decisions next.</span></footer></div>
    </main></div>;
}
