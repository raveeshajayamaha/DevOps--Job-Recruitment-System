import { useEffect, useCallback, useRef, useState } from "react";
import { getAdminApplications, getAdminApplicationById, getAdminDashboard, getCandidateResume } from "../../services/adminService";
import AdminSidebar from "./AdminSidebar";
import { useAdminTheme } from "./useAdminTheme";
import "./dashboard.css";
import "./applications.css";

const PAGE_SIZE = 6;
const supportedStatuses = ["pending", "shortlisted", "interview", "rejected"];

function formatDate(value, options = { year: "numeric", month: "short", day: "numeric" }) {
  if (!value) return "Not provided";
  const date = new Date(`${value}T00:00:00`);
  return Number.isNaN(date.getTime()) ? "Not provided" : date.toLocaleDateString("en", options);
}

function displayValue(value) {
  if (Array.isArray(value)) return value.length ? value.join(", ") : "Not provided";
  return value === undefined || value === null || value === "" ? "Not provided" : value;
}

function useAdminRequest(load) {
  const [attempt, setAttempt] = useState(0);
  const [result, setResult] = useState(null);

  useEffect(() => {
    if (!load) return;
    const controller = new AbortController();
    const { signal } = controller;
    load(signal)
      .then((data) => {
        if (!signal.aborted) setResult({ load, data });
      })
      .catch(() => {
        if (!signal.aborted) setResult({ load, failed: true });
      });
    return () => controller.abort();
  }, [load, attempt]);

  function retry() {
    setResult(null);
    setAttempt((value) => value + 1);
  }

  return { ...(result?.load === load ? result : {}), retry };
}

function loadSummary(signal) {
  return getAdminDashboard({}, signal);
}

function ApplicationDetails({ id }) {
  const [downloadStatus, setDownloadStatus] = useState("idle");
  const load = useCallback((signal) => getAdminApplicationById(id, signal), [id]);
  const { data, failed, retry } = useAdminRequest(load);
  if (failed) return <p role="alert"><span id="admin-application-modal-title">Unable to load application details.</span> <button type="button" className="admin-application-view" onClick={retry}>Retry</button></p>;
  if (!data) return <p role="status" id="admin-application-modal-title">Loading application details…</p>;

  const { application } = data;
  const { resume, candidateId } = application;

  async function downloadResume() {
    setDownloadStatus("loading");
    try {
      const blob = await getCandidateResume(candidateId);
      const link = document.createElement("a");
      link.href = URL.createObjectURL(blob);
      link.download = resume.name;
      link.click();
      setTimeout(() => URL.revokeObjectURL(link.href), 1000);
      setDownloadStatus("idle");
    } catch {
      setDownloadStatus("error");
    }
  }

  return <>
    <h2 id="admin-application-modal-title">{displayValue(application.candidateName)}</h2>
    <dl>
      <div><dt>Email</dt><dd>{displayValue(application.email)}</dd></div>
      <div><dt>Job title</dt><dd>{displayValue(application.jobTitle)}</dd></div>
      <div><dt>Company</dt><dd>{displayValue(application.company)}</dd></div>
      <div><dt>Applied date</dt><dd>{formatDate(application.appliedDate, { year: "numeric", month: "long", day: "numeric" })}</dd></div>
      <div><dt>Status</dt><dd><span className={`admin-application-status ${application.status}`}><span/>{displayValue(application.status)}</span></dd></div>
      <div><dt>Experience</dt><dd>{displayValue(application.experience)}</dd></div>
      <div><dt>Skills</dt><dd>{displayValue(application.skills)}</dd></div>
      <div><dt>Resume</dt><dd>
        {resume?.available ? <>
          {resume.name}{" "}
          <button type="button" className="admin-application-view" disabled={downloadStatus === "loading"} onClick={downloadResume}>
            {downloadStatus === "loading" ? "Downloading…" : "Download Resume"}
          </button>
          {downloadStatus === "error" && <p role="alert">Unable to download resume. Please try again.</p>}
        </> : "No resume uploaded"}
      </dd></div>
    </dl>
  </>;
}

function AdminApplications() {
  const { theme } = useAdminTheme();
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("");
  const [page, setPage] = useState(1);
  const [selectedId, setSelectedId] = useState(null);
  const modalRef = useRef(null);
  const triggerRef = useRef(null);

  useEffect(() => {
    if (!selectedId) return undefined;
    modalRef.current?.focus();
    const handleKeyDown = (event) => { if (event.key === "Escape") setSelectedId(null); };
    document.addEventListener("keydown", handleKeyDown);
    return () => { document.removeEventListener("keydown", handleKeyDown); triggerRef.current?.focus(); };
  }, [selectedId]);

  const { data: summary, failed: summaryFailed, retry: retrySummary } = useAdminRequest(loadSummary);
  const counts = summary?.applicationStatuses;
  const loadApplications = useCallback((signal) => getAdminApplications({
    search: search.trim(), status, page, limit: PAGE_SIZE,
  }, signal), [search, status, page]);
  const { data: list, failed, retry } = useAdminRequest(loadApplications);
  const pageCount = list ? Math.ceil(list.total / list.limit) : 0;
  const updateFilter = (setter, value) => { setter(value); setPage(1); };

  return <div className="admin-dashboard" data-admin-theme={theme}>
    <AdminSidebar />
    <main className="admin-main">
      <header className="admin-topbar"><div className="admin-breadcrumb"><span>Workspace</span><span className="admin-breadcrumb-separator">/</span><strong>Application Management</strong></div><div className="admin-topbar-right"><div className="admin-avatar" aria-label="Admin profile">AD</div></div></header>
      <div className="admin-content">
        <section className="admin-welcome"><div><p className="admin-eyebrow">ADMINISTRATION</p><h1>Application Management</h1><p className="admin-welcome-copy">Review applications across the platform.</p></div></section>
        {summaryFailed && <div className="admin-sample-notice" role="alert">
          Unable to load application statistics. <button type="button" className="admin-application-view" onClick={retrySummary}>Retry</button>
        </div>}
        <section className="admin-overview-grid admin-applications-summary" aria-label="Application statistics">
          {[
            ["Total Applications", summary?.totalApplications, "blue"],
            ["Pending", counts && (counts.pending ?? 0), "amber"],
            ["Shortlisted", counts && (counts.shortlisted ?? 0), "teal"],
            ["Interview", counts && (counts.interview ?? 0), "violet"],
            ["Rejected", counts && (counts.rejected ?? 0), "rose"],
          ].map(([label, value, tone]) => <article className="admin-stat-card" key={label}><div className={`admin-stat-icon ${tone}`} aria-hidden="true">{label === "Total Applications" ? "A" : label.charAt(0)}</div><div className="admin-stat-content"><span className="admin-stat-label">{label}</span><strong className="admin-stat-value">{value ?? "—"}</strong><span className="admin-applications-caption">All applications</span></div></article>)}
        </section>
        <section className="admin-panel admin-applications-panel" aria-labelledby="admin-applications-title">
          <div className="admin-panel-heading"><div><h2 id="admin-applications-title">Applications</h2><p>Search applications or filter by status.</p></div></div>
          <div className="admin-applications-filters">
            <label className="admin-applications-search"><span className="admin-sr-only">Search candidate, email, job, or company</span><span aria-hidden="true">⌕</span><input type="search" maxLength={200} placeholder="Search candidate, email, job, or company" value={search} onChange={(event) => updateFilter(setSearch, event.target.value)}/></label>
            <label className="admin-applications-select"><span>Status</span><select value={status} onChange={(event) => updateFilter(setStatus, event.target.value)}><option value="">All statuses</option>{supportedStatuses.map((value) => <option key={value} value={value}>{value.charAt(0).toUpperCase() + value.slice(1)}</option>)}</select></label>
          </div>
          {failed ? (
            <div className="admin-applications-empty" role="alert">
              <h3>Unable to load applications</h3>
              <button type="button" className="admin-application-view" onClick={retry}>Retry</button>
            </div>
          ) : !list ? (
            <div className="admin-applications-empty" role="status">Loading applications…</div>
          ) : list.applications.length ? <>
            <div className="admin-applications-table-wrap"><table className="admin-applications-table"><thead><tr><th scope="col">Candidate</th><th scope="col">Job title</th><th scope="col">Company</th><th scope="col">Applied date</th><th scope="col">Status</th><th scope="col"><span className="admin-sr-only">Actions</span></th></tr></thead><tbody>{list.applications.map((application) => <tr key={application.id}><td><strong>{displayValue(application.candidateName)}</strong></td><td>{displayValue(application.jobTitle)}</td><td>{displayValue(application.company)}</td><td><time dateTime={application.appliedDate}>{formatDate(application.appliedDate)}</time></td><td><span className={`admin-application-status ${application.status}`}><span/>{application.status}</span></td><td><button className="admin-application-view" type="button" onClick={(event) => { triggerRef.current = event.currentTarget; setSelectedId(application.id); }}>View details</button></td></tr>)}</tbody></table></div>
            {pageCount > 1 && <div className="admin-applications-pagination"><span>Showing {(list.page - 1) * list.limit + 1}–{Math.min(list.page * list.limit, list.total)} of {list.total} applications</span><div><button type="button" onClick={() => setPage((current) => Math.max(1, current - 1))} disabled={page === 1}>Previous</button><span>Page {list.page} of {pageCount}</span><button type="button" onClick={() => setPage((current) => Math.min(pageCount, current + 1))} disabled={page === pageCount}>Next</button></div></div>}
          </> : <div className="admin-applications-empty"><span aria-hidden="true">⌕</span><h3>No applications found</h3><p>{search.trim() || status ? "Try another search or status." : "No applications have been submitted yet."}</p></div>}
        </section>
        <footer className="admin-footer">© 2026 JobRecruit <span>•</span> Admin application management</footer>
      </div>
    </main>
    {selectedId && <div className="admin-application-modal-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) setSelectedId(null); }}><section ref={modalRef} tabIndex={-1} className="admin-application-modal" role="dialog" aria-modal="true" aria-labelledby="admin-application-modal-title"><button className="admin-application-modal-close" type="button" onClick={() => setSelectedId(null)} aria-label="Close details">×</button><p className="admin-eyebrow">APPLICATION DETAILS</p>
      <ApplicationDetails id={selectedId} />
      <button className="admin-application-modal-done" type="button" onClick={() => setSelectedId(null)}>Close</button></section></div>}
  </div>;
}

export default AdminApplications;
