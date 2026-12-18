import { useCallback, useEffect, useRef, useState } from "react";
import { getAdminDashboard, getAdminUserById, getAdminUsers } from "../../services/adminService";
import AdminSidebar from "./AdminSidebar";
import { useAdminTheme } from "./useAdminTheme";
import "./dashboard.css";
import "./users.css";

const PAGE_SIZE = 6;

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

function label(value) {
  return value.charAt(0).toUpperCase() + value.slice(1);
}

function registeredDate(value, month) {
  return value ? new Date(`${value}T00:00:00`).toLocaleDateString("en", { year: "numeric", month, day: "numeric" }) : "—";
}

function UserDetails({ id }) {
  const load = useCallback((signal) => getAdminUserById(id, signal), [id]);
  const { data, failed, retry } = useAdminRequest(load);
  const user = data?.user;

  if (failed) return <p role="alert"><span id="admin-user-modal-title">Unable to load user details.</span> <button className="admin-user-view" onClick={retry} type="button">Retry</button></p>;
  if (!user) return <p role="status" id="admin-user-modal-title">Loading details…</p>;

  return <>
    <h2 id="admin-user-modal-title">{user.name}</h2><p className="admin-user-modal-email">{user.email}</p>
    <dl>
      <div><dt>Role</dt><dd>{label(user.role)}</dd></div>
      <div><dt>Status</dt><dd>{label(user.status)}</dd></div>
      <div><dt>Registered</dt><dd>{registeredDate(user.registered, "long")}</dd></div>
      <div><dt>Record ID</dt><dd>{user.id}</dd></div>
    </dl>
  </>;
}

function AdminUsers() {
  const { theme } = useAdminTheme();
  const [search, setSearch] = useState("");
  const [role, setRole] = useState("");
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
  const loadUsers = useCallback((signal) => getAdminUsers({
    search: search.trim(), role, status, page, limit: PAGE_SIZE,
  }, signal), [search, role, status, page]);
  const { data: list, failed, retry } = useAdminRequest(loadUsers);
  const pageCount = list ? Math.ceil(list.total / list.limit) : 0;

  function updateFilter(setter, value) {
    setter(value);
    setPage(1);
  }

  return (
    <div className="admin-dashboard" data-admin-theme={theme}>
      <AdminSidebar />

      <main className="admin-main">
        <header className="admin-topbar">
          <div className="admin-breadcrumb"><span>Workspace</span><span className="admin-breadcrumb-separator">/</span><strong>User Management</strong></div>
          <div className="admin-topbar-right"><div className="admin-avatar" aria-label="Admin profile">AD</div></div>
        </header>
        <div className="admin-content">
          <section className="admin-welcome">
            <div><p className="admin-eyebrow">ADMINISTRATION</p><h1>User Management</h1><p className="admin-welcome-copy">Review registered accounts on the platform.</p></div>
          </section>
          {summaryFailed && <div className="admin-sample-notice" role="alert">
            Unable to load user statistics. <button className="admin-user-view" type="button" onClick={retrySummary}>Retry</button>
          </div>}

          <section className="admin-overview-grid admin-users-summary" aria-label="User statistics">
            {[
              ["Total Users", summary?.totalUsers, "blue"],
              ["Candidates", summary?.candidates, "violet"],
              ["Recruiters", summary?.recruiters, "teal"],
              ["Active Users", summary?.activeUsers, "amber"],
            ].map(([label, value, tone]) => <article className="admin-stat-card" key={label}>
              <div className={`admin-stat-icon ${tone}`} aria-hidden="true">{label === "Candidates" ? "◉" : label === "Recruiters" ? "♧" : "♙"}</div>
              <div className="admin-stat-content"><span className="admin-stat-label">{label}</span><strong className="admin-stat-value">{value ?? "—"}</strong><span className="admin-users-caption">All accounts</span></div>
            </article>)}
          </section>

          <section className="admin-panel admin-users-panel" aria-labelledby="admin-users-list-title">
            <div className="admin-panel-heading admin-users-heading"><div><h2 id="admin-users-list-title">Platform users</h2><p>Search by name or email and filter by role or status.</p></div></div>
            <div className="admin-users-filters">
              <label className="admin-users-search"><span className="admin-sr-only">Search by name or email</span><span aria-hidden="true">⌕</span><input type="search" maxLength={200} placeholder="Search by name or email" value={search} onChange={(event) => updateFilter(setSearch, event.target.value)} /></label>
              <label className="admin-users-select"><span>Role</span><select value={role} onChange={(event) => updateFilter(setRole, event.target.value)}><option value="">All</option><option value="candidate">Candidate</option><option value="recruiter">Recruiter</option><option value="admin">Admin</option></select></label>
              <label className="admin-users-select"><span>Status</span><select value={status} onChange={(event) => updateFilter(setStatus, event.target.value)}><option value="">All</option><option value="active">Active</option><option value="inactive">Inactive</option></select></label>
            </div>
            {failed ? (
              <div className="admin-users-empty" role="alert">
                <h3>Unable to load users</h3>
                <button className="admin-user-view" type="button" onClick={retry}>Retry</button>
              </div>
            ) : !list ? (
              <div className="admin-users-empty" role="status">Loading users…</div>
            ) : list.users.length ? <>
              <div className="admin-users-table-wrap"><table className="admin-users-table"><thead><tr><th scope="col">Name</th><th scope="col">Email</th><th scope="col">Role</th><th scope="col">Status</th><th scope="col">Registration date</th><th scope="col"><span className="admin-sr-only">Actions</span></th></tr></thead>
                <tbody>{list.users.map((user) => <tr key={user.id}>
                  <td><div className="admin-user-name"><span className="admin-user-avatar">{user.name.split(" ").map((part) => part[0]).slice(0, 2).join("")}</span><strong>{user.name}</strong></div></td>
                  <td className="admin-user-email">{user.email}</td><td><span className={`admin-role-badge ${user.role}`}>{label(user.role)}</span></td>
                  <td><span className={`admin-status-badge ${user.status}`}><span />{label(user.status)}</span></td>
                  <td><time dateTime={user.registered}>{registeredDate(user.registered, "short")}</time></td>
                  <td><button className="admin-user-view" type="button" onClick={(event) => { triggerRef.current = event.currentTarget; setSelectedId(user.id); }}>View details</button></td>
                </tr>)}</tbody>
              </table></div>
              <div className="admin-users-pagination"><span>Showing {(list.page - 1) * list.limit + 1}–{Math.min(list.page * list.limit, list.total)} of {list.total} users</span><div><button type="button" onClick={() => setPage((current) => Math.max(1, current - 1))} disabled={page === 1} aria-label="Previous page">Previous</button><span>Page {list.page} of {pageCount}</span><button type="button" onClick={() => setPage((current) => Math.min(pageCount, current + 1))} disabled={page === pageCount} aria-label="Next page">Next</button></div></div>
            </> : <div className="admin-users-empty"><span aria-hidden="true">⌕</span><h3>No users found</h3><p>Try a different name, email, role, or status filter.</p></div>}
          </section>
          <footer className="admin-footer">© 2026 JobRecruit <span>•</span> Admin user management</footer>
        </div>
      </main>

      {selectedId && <div className="admin-user-modal-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) setSelectedId(null); }}>
        <section ref={modalRef} tabIndex={-1} className="admin-user-modal" role="dialog" aria-modal="true" aria-labelledby="admin-user-modal-title">
          <button className="admin-user-modal-close" type="button" onClick={() => setSelectedId(null)} aria-label="Close details">×</button>
          <p className="admin-eyebrow">Account details</p>
          <UserDetails id={selectedId} />
          <button className="admin-user-modal-done" type="button" onClick={() => setSelectedId(null)}>Close</button>
        </section>
      </div>}
    </div>
  );
}

export default AdminUsers;
