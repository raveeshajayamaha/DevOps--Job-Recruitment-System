import { useEffect, useState } from "react";
import { getAdminDashboard } from "../../services/adminService";
import AdminSidebar from "./AdminSidebar";
import { useAdminTheme } from "./useAdminTheme";
import "./dashboard.css";

const overviewCards = [
  { label: "Total Users", field: "totalUsers", icon: "♙", tone: "blue" },
  { label: "Active Users", field: "activeUsers", icon: "✓", tone: "teal" },
  { label: "Total Candidates", field: "candidates", icon: "◎", tone: "violet" },
  { label: "Total Recruiters", field: "recruiters", icon: "♧", tone: "teal" },
  { label: "Total Jobs", field: "totalJobs", icon: "▤", tone: "amber" },
  { label: "Total Applications", field: "totalApplications", icon: "✓", tone: "rose" },
];

const activityTones = ["blue", "violet", "amber", "teal", "rose"];

function AdminDashboard() {
  const { theme } = useAdminTheme();
  const [dashboard, setDashboard] = useState(null);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const today = new Date();

  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;

    getAdminDashboard({}, signal)
      .then((data) => {
        if (signal.aborted) return;
        if (!Array.isArray(data?.recentActivity) || overviewCards.some(({ field }) => !Number.isFinite(data[field]))) {
          setFailed(true);
          return;
        }
        setDashboard(data);
      })
      .catch(() => {
        if (!signal.aborted) setFailed(true);
      });

    return () => controller.abort();
  }, [attempt]);

  function retry() {
    setFailed(false);
    setAttempt((previous) => previous + 1);
  }

  const recentActivity = dashboard?.recentActivity ?? [];

  return (
    <div className="admin-dashboard" data-admin-theme={theme}>
      <AdminSidebar />

      <main className="admin-main">
        <header className="admin-topbar">
          <div className="admin-breadcrumb"><span>Workspace</span><span className="admin-breadcrumb-separator">/</span><strong>Overview</strong></div>
          <div className="admin-topbar-right">
            <div className="admin-avatar" aria-label="Admin profile">AD</div>
          </div>
        </header>

        <div className="admin-content">
          <section className="admin-welcome">
            <div>
              <p className="admin-eyebrow">{today.toLocaleDateString("en-US", { dateStyle: "full" }).toUpperCase()}</p>
              <h1>Good morning, Admin</h1>
              <p className="admin-welcome-copy">Here&apos;s an overview of what&apos;s happening across your recruitment platform.</p>
            </div>
            <button className="admin-period-button" type="button" disabled>
              <span aria-hidden="true">◷</span> All time <span aria-hidden="true">⌄</span>
            </button>
          </section>

          {failed ? (
            <div className="admin-sample-notice" role="alert">
              <strong>Unable to load the dashboard.</strong>
              <button className="admin-view-button" type="button" onClick={retry}>Retry</button>
            </div>
          ) : !dashboard && (
            <div className="admin-sample-notice" role="status">Loading dashboard…</div>
          )}

          <section className="admin-overview-grid" aria-label="Platform overview statistics">
            {overviewCards.map((card) => (
              <article className="admin-stat-card" key={card.label}>
                <div className={`admin-stat-icon ${card.tone}`} aria-hidden="true">{card.icon}</div>
                <div className="admin-stat-content">
                  <span className="admin-stat-label">{card.label}</span>
                  <strong className="admin-stat-value">{dashboard?.[card.field].toLocaleString("en-US") ?? "—"}</strong>
                </div>
                <span className="admin-stat-menu" aria-hidden="true">···</span>
              </article>
            ))}
          </section>

          <section className="admin-panel admin-activity-panel">
            <div className="admin-panel-heading">
              <div>
                <h2>Recent activity</h2>
                <p>The latest events across the platform.</p>
              </div>
              <button className="admin-view-button" type="button" disabled>View activity <span aria-hidden="true">→</span></button>
            </div>
            <div className="admin-activity-list">
              {recentActivity.map(({ id, actor, actorRole, action, target, timestamp }, index) => (
                <article className="admin-activity-row" key={id}>
                  <div className={`admin-activity-avatar ${activityTones[index % activityTones.length]}`}>
                    {actor?.trim().split(/\s+/).slice(0, 2).map((word) => word[0]).join("").toUpperCase()}
                  </div>
                  <div className="admin-activity-copy">
                    <strong>{[action, target].filter(Boolean).join(" · ")}</strong>
                    <span>{[actor, actorRole].filter(Boolean).join(" · ")}</span>
                  </div>
                  <time dateTime={timestamp}>
                    {new Date(timestamp).toLocaleString("en-US", { dateStyle: "medium", timeStyle: "short" })}
                  </time>
                  <span className="admin-activity-chevron" aria-hidden="true">›</span>
                </article>
              ))}
            </div>
            {dashboard && (
              <div className="admin-activity-footer">
                {recentActivity.length
                  ? `Showing ${recentActivity.length} recent ${recentActivity.length === 1 ? "event" : "events"}`
                  : "No recent activity."}
              </div>
            )}
          </section>

          <footer className="admin-footer">© {today.getFullYear()} JobRecruit <span>•</span> Admin dashboard</footer>
        </div>
      </main>
    </div>
  );
}

export default AdminDashboard;
