import { useEffect, useCallback, useRef, useState } from "react";
import { getAdminDashboard, getAdminJobById, getAdminJobs, getAdminUserById } from "../../services/adminService";
import AdminSidebar from "./AdminSidebar";
import { useAdminTheme } from "./useAdminTheme";
import "./dashboard.css";
import "./jobs.css";

const PAGE_SIZE = 5;
const statuses = ["active", "closed"];
const jobTypes = ["Full-time", "Part-time", "Contract", "Internship", "Hybrid", "Remote"];

function formatDate(value, options = { year: "numeric", month: "short", day: "numeric" }) {
  if (!value) return "Not provided";
  return new Date(`${value}T00:00:00`).toLocaleDateString("en", options);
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

function Recruiter({ id }) {
  const load = useCallback((signal) => getAdminUserById(id, signal), [id]);
  const { data, failed, retry } = useAdminRequest(load);
  if (failed) return <>Unavailable <button type="button" className="admin-job-view" onClick={retry}>Retry</button></>;
  if (!data) return "Loading recruiter…";
  return <>{data.user.name}<br />{data.user.email}</>;
}

function JobDetails({ id }) {
  const load = useCallback((signal) => getAdminJobById(id, signal), [id]);
  const { data, failed, retry } = useAdminRequest(load);
  if (failed) return <p role="alert"><span id="admin-job-modal-title">Unable to load job details.</span> <button type="button" className="admin-job-view" onClick={retry}>Retry</button></p>;
  if (!data) return <p role="status" id="admin-job-modal-title">Loading job details…</p>;

  const { job } = data;
  return <>
    <h2 id="admin-job-modal-title">{job.title}</h2><p className="admin-job-modal-company">{job.company} · {job.location}</p><p className="admin-job-modal-description">{job.description}</p><dl>
      <div><dt>Recruiter</dt><dd>{job.recruiter ? <Recruiter id={job.recruiter} /> : "Unavailable"}</dd></div>
      <div><dt>Job type</dt><dd>{job.jobType}</dd></div>
      <div><dt>Status</dt><dd>{job.status}</dd></div>
      <div><dt>Applicants</dt><dd>{job.applicantsCount}</dd></div>
      <div><dt>Posted</dt><dd>{formatDate(job.postedDate, { year: "numeric", month: "long", day: "numeric" })}</dd></div>
      <div><dt>Experience</dt><dd>{job.experienceLevel}</dd></div>
      <div><dt>Deadline</dt><dd>{formatDate(job.deadline, { year: "numeric", month: "long", day: "numeric" })}</dd></div>
      <div><dt>Skills</dt><dd>{job.skills.join(", ") || "Not provided"}</dd></div>
    </dl>
    <h3>Requirements</h3><ul>{job.requirements.map((item) => <li key={item}>{item}</li>)}</ul>
  </>;
}

function AdminJobs() {
  const { theme } = useAdminTheme();
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("");
  const [jobType, setJobType] = useState("");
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
  const loadJobs = useCallback((signal) => getAdminJobs({
    search: search.trim(), status, jobType, page, limit: PAGE_SIZE,
  }, signal), [search, status, jobType, page]);
  const { data: list, failed, retry } = useAdminRequest(loadJobs);
  const pageCount = list ? Math.ceil(list.total / list.limit) : 0;
  const updateFilter = (setter, value) => { setter(value); setPage(1); };

  return <div className="admin-dashboard" data-admin-theme={theme}>
    <AdminSidebar />
    <main className="admin-main">
      <header className="admin-topbar"><div className="admin-breadcrumb"><span>Workspace</span><span className="admin-breadcrumb-separator">/</span><strong>Job Management</strong></div><div className="admin-topbar-right"><div className="admin-avatar" aria-label="Admin profile">AD</div></div></header>
      <div className="admin-content">
        <section className="admin-welcome"><div><p className="admin-eyebrow">ADMINISTRATION</p><h1>Job Management</h1><p className="admin-welcome-copy">Review job postings across the platform.</p></div></section>
        {summaryFailed && <div className="admin-sample-notice" role="alert">
          Unable to load job statistics. <button type="button" className="admin-job-view" onClick={retrySummary}>Retry</button>
        </div>}
        <section className="admin-overview-grid admin-jobs-summary" aria-label="Job statistics">
          {[
            ["Total Jobs", summary?.totalJobs, "blue"],
            ["Active Jobs", summary && (summary.jobStatuses.active ?? 0), "teal"],
            ["Closed Jobs", summary && (summary.jobStatuses.closed ?? 0), "violet"],
          ].map(([label, value, tone]) => <article className="admin-stat-card" key={label}><div className={`admin-stat-icon ${tone}`} aria-hidden="true">{label === "Active Jobs" ? "A" : label === "Closed Jobs" ? "C" : "J"}</div><div className="admin-stat-content"><span className="admin-stat-label">{label}</span><strong className="admin-stat-value">{value ?? "—"}</strong><span className="admin-jobs-caption">All postings</span></div></article>)}
        </section>
        <section className="admin-panel admin-jobs-panel" aria-labelledby="admin-jobs-list-title">
          <div className="admin-panel-heading"><div><h2 id="admin-jobs-list-title">Job postings</h2><p>Search by title, company or location and filter by status or job type.</p></div></div>
          <div className="admin-jobs-filters">
            <label className="admin-jobs-search"><span className="admin-sr-only">Search title, company or location</span><span aria-hidden="true">⌕</span><input type="search" maxLength={200} placeholder="Search title, company or location" value={search} onChange={(event) => updateFilter(setSearch, event.target.value)}/></label>
            <label className="admin-jobs-select"><span>Job status</span><select value={status} onChange={(event) => updateFilter(setStatus, event.target.value)}><option value="">All statuses</option>{statuses.map((value) => <option key={value} value={value}>{value}</option>)}</select></label>
            <label className="admin-jobs-select"><span>Job type</span><select value={jobType} onChange={(event) => updateFilter(setJobType, event.target.value)}><option value="">All types</option>{jobTypes.map((value) => <option key={value} value={value}>{value}</option>)}</select></label>
          </div>
          {failed ? (
            <div className="admin-jobs-empty" role="alert">
              <h3>Unable to load jobs</h3>
              <button type="button" className="admin-job-view" onClick={retry}>Retry</button>
            </div>
          ) : !list ? (
            <div className="admin-jobs-empty" role="status">Loading jobs…</div>
          ) : list.jobs.length ? <>
            <div className="admin-jobs-table-wrap"><table className="admin-jobs-table"><thead><tr><th>Job title</th><th>Company</th><th>Location</th><th>Job type</th><th>Status</th><th>Applicants</th><th>Posted date</th><th><span className="admin-sr-only">Actions</span></th></tr></thead><tbody>{list.jobs.map((job) => <tr key={job.id}><td><strong className="admin-job-title">{job.title}</strong></td><td>{job.company}</td><td>{job.location}</td><td>{job.jobType}</td><td><span className={`admin-job-status ${job.status}`}><span/>{job.status}</span></td><td>{job.applicantsCount}</td><td><time dateTime={job.postedDate}>{formatDate(job.postedDate)}</time></td><td><button className="admin-job-view" type="button" onClick={(event) => { triggerRef.current = event.currentTarget; setSelectedId(job.id); }}>View details</button></td></tr>)}</tbody></table></div>
            <div className="admin-jobs-pagination"><span>Showing {(list.page - 1) * list.limit + 1}–{Math.min(list.page * list.limit, list.total)} of {list.total} jobs</span><div><button type="button" onClick={() => setPage((current) => Math.max(1, current - 1))} disabled={page === 1}>Previous</button><span>Page {list.page} of {pageCount}</span><button type="button" onClick={() => setPage((current) => Math.min(pageCount, current + 1))} disabled={page === pageCount}>Next</button></div></div>
          </> : <div className="admin-jobs-empty"><span aria-hidden="true">⌕</span><h3>No jobs found</h3><p>{search.trim() || status || jobType ? "Try another search or filter." : "No jobs have been posted yet."}</p></div>}
        </section>
        <footer className="admin-footer">© 2026 JobRecruit <span>•</span> Admin job management</footer>
      </div>
    </main>
    {selectedId && <div className="admin-job-modal-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) setSelectedId(null); }}><section ref={modalRef} tabIndex={-1} className="admin-job-modal" role="dialog" aria-modal="true" aria-labelledby="admin-job-modal-title"><button className="admin-job-modal-close" type="button" onClick={() => setSelectedId(null)} aria-label="Close details">×</button><p className="admin-eyebrow">Job details</p>
      <JobDetails id={selectedId} />
      <button className="admin-job-modal-done" type="button" onClick={() => setSelectedId(null)}>Close</button></section></div>}
  </div>;
}

export default AdminJobs;
