import { useCallback, useEffect, useState } from "react";
import { getAdminActivityLogs } from "../../services/adminService";
import AdminSidebar from "./AdminSidebar";
import { useAdminTheme } from "./useAdminTheme";
import "./dashboard.css";
import "./activityLogs.css";

const PAGE_SIZE = 6;

const categoryTones = {
  User: "violet",
  Job: "blue",
  Application: "teal",
  Interview: "amber",
};

const summaryCards = [
  ["Total Activities", "", "blue"],
  ["User Activities", "User", "violet"],
  ["Job Activities", "Job", "teal"],
  ["Application Activities", "Application", "amber"],
];

function useAdminRequest(load) {
  const [attempt, setAttempt] = useState(0);
  const [result, setResult] = useState(null);

  useEffect(() => {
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

function ActivityLogs() {
  const { theme } = useAdminTheme();
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState("");
  const [dateFilter, setDateFilter] = useState("");
  const [page, setPage] = useState(1);

  const loadSummary = useCallback((signal) => Promise.all(
    summaryCards.map(([, category]) =>
      getAdminActivityLogs({ category, days: dateFilter, limit: 1 }, signal).then(({ total }) => total)
    )
  ), [dateFilter]);
  const { data: totals, failed: summaryFailed, retry: retrySummary } = useAdminRequest(loadSummary);

  const loadActivities = useCallback((signal) => getAdminActivityLogs({
    search: search.trim(), category, days: dateFilter, page, limit: PAGE_SIZE,
  }, signal), [search, category, dateFilter, page]);
  const { data: list, failed, retry } = useAdminRequest(loadActivities);
  const pageCount = list ? Math.ceil(list.total / list.limit) : 0;
  const updateFilter = (setter, value) => {
    setter(value);
    setPage(1);
  };

  return (
    <div className="admin-dashboard" data-admin-theme={theme}>
      <AdminSidebar />
      <main className="admin-main">
        <header className="admin-topbar">
          <div className="admin-breadcrumb"><span>Workspace</span><span className="admin-breadcrumb-separator">/</span><strong>Activity Logs</strong></div>
          <div className="admin-topbar-right"><div className="admin-avatar" aria-label="Admin profile">AD</div></div>
        </header>
        <div className="admin-content">
          <section className="admin-welcome">
            <div><p className="admin-eyebrow">ADMINISTRATION</p><h1>Activity Logs</h1><p className="admin-welcome-copy">Browse recorded activity across the platform.</p></div>
          </section>

          {summaryFailed && (
            <div className="admin-sample-notice" role="alert">
              Unable to load activity totals. <button type="button" className="admin-view-button" onClick={retrySummary}>Retry</button>
            </div>
          )}

          <section className="admin-overview-grid admin-activity-logs-summary" aria-label="Activity totals">
            {summaryCards.map(([label, , tone], index) => (
              <article className="admin-stat-card" key={label}>
                <div className={`admin-stat-icon ${tone}`} aria-hidden="true">{label === "Total Activities" ? "T" : label.charAt(0)}</div>
                <div className="admin-stat-content"><span className="admin-stat-label">{label}</span><strong className="admin-stat-value">{totals?.[index] ?? "—"}</strong><span className="admin-activity-logs-caption">{dateFilter ? `Last ${dateFilter} days` : "All dates"}</span></div>
              </article>
            ))}
          </section>

          <section className="admin-panel admin-activity-logs-panel" aria-labelledby="admin-activity-logs-title">
            <div className="admin-panel-heading"><div><h2 id="admin-activity-logs-title">Activity records</h2><p>Search by actor, action or target.</p></div></div>
            <div className="admin-activity-logs-filters">
              <label className="admin-activity-logs-search">
                <span className="admin-sr-only">Search activities</span><span aria-hidden="true">⌕</span>
                <input type="search" maxLength={200} placeholder="Search activity, actor, or target" value={search} onChange={(event) => updateFilter(setSearch, event.target.value)} />
              </label>
              <label className="admin-activity-logs-select"><span>Category</span><select value={category} onChange={(event) => updateFilter(setCategory, event.target.value)}><option value="">All categories</option>{Object.keys(categoryTones).map((value) => <option key={value}>{value}</option>)}</select></label>
              <label className="admin-activity-logs-select"><span>Date range</span><select value={dateFilter} onChange={(event) => updateFilter(setDateFilter, event.target.value)}><option value="">All dates</option><option value="7">Last 7 days</option><option value="30">Last 30 days</option></select></label>
            </div>

            {failed ? (
              <div className="admin-activity-logs-empty" role="alert">
                <h3>Unable to load activity records</h3>
                <button type="button" className="admin-view-button" onClick={retry}>Retry</button>
              </div>
            ) : !list ? (
              <div className="admin-activity-logs-empty" role="status">Loading activity records…</div>
            ) : list.activities.length ? <>
              <div className="admin-activity-logs-table-wrap">
                <table className="admin-activity-logs-table">
                  <thead><tr><th scope="col">Category</th><th scope="col">Activity</th><th scope="col">Actor</th><th scope="col">Target</th><th scope="col">Date and time</th></tr></thead>
                  <tbody>{list.activities.map((activity) => (
                    <tr key={activity.id}>
                      <td><span className={`admin-activity-category ${categoryTones[activity.category]}`}>{activity.category}</span></td>
                      <td className="admin-activity-action">{activity.action}</td>
                      <td>{activity.actor}</td><td>{activity.target}</td>
                      <td><time dateTime={activity.timestamp}>{new Date(activity.timestamp).toLocaleString("en", { year: "numeric", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" })}</time></td>
                    </tr>
                  ))}</tbody>
                </table>
              </div>
              <div className="admin-activity-logs-pagination"><span>Showing {(list.page - 1) * list.limit + 1}–{Math.min(list.page * list.limit, list.total)} of {list.total} activities</span><div><button type="button" onClick={() => setPage((current) => Math.max(1, current - 1))} disabled={page === 1} aria-label="Previous page">Previous</button><span>Page {list.page} of {pageCount}</span><button type="button" onClick={() => setPage((current) => Math.min(pageCount, current + 1))} disabled={page === pageCount} aria-label="Next page">Next</button></div></div>
            </> : <div className="admin-activity-logs-empty"><span aria-hidden="true">⌕</span><h3>No activity records found</h3><p>{search.trim() || category || dateFilter ? "Try a different search term, category, or date range." : "No activity has been recorded yet."}</p></div>}
          </section>
          <footer className="admin-footer">© 2026 JobRecruit <span>•</span> Admin activity logs</footer>
        </div>
      </main>
    </div>
  );
}

export default ActivityLogs;
