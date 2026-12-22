import { useEffect, useRef, useState } from "react";
import { version } from "../../../package.json";
import { getProfile, updateProfile } from "../../services/profileService";
import AdminSidebar from "./AdminSidebar";
import { useAdminTheme } from "./useAdminTheme";
import "./dashboard.css";
import "./settings.css";

function AdminSettings() {
  const { theme, setTheme } = useAdminTheme();
  const [profile, setProfile] = useState(null);
  const [formValues, setFormValues] = useState(null);
  const [attempt, setAttempt] = useState(0);
  const [loadFailed, setLoadFailed] = useState(false);
  const [saving, setSaving] = useState(false);
  const [statusMessage, setStatusMessage] = useState("");
  const [formError, setFormError] = useState("");
  const saveRequest = useRef(null);

  useEffect(() => {
    const controller = new AbortController();
    getProfile(controller.signal)
      .then(({ profile }) => {
        if (controller.signal.aborted) return;
        if (!profile) {
          setLoadFailed(true);
          return;
        }
        setProfile(profile);
        setFormValues(profile);
      })
      .catch(() => {
        if (!controller.signal.aborted) setLoadFailed(true);
      });
    return () => {
      controller.abort();
      saveRequest.current?.abort();
    };
  }, [attempt]);

  const updateField = (field, value) => {
    setFormValues((current) => ({ ...current, [field]: value }));
    setFormError("");
    setStatusMessage("");
  };

  const saveProfile = async (event) => {
    event.preventDefault();
    if (!profile || saving) return;
    const firstName = formValues.firstName.trim();
    const lastName = formValues.lastName.trim();
    setStatusMessage("");
    if (!firstName || !lastName) {
      setFormError("Enter both your first and last name.");
      return;
    }

    const controller = new AbortController();
    saveRequest.current = controller;
    setSaving(true);
    setFormError("");
    try {
      const updated = await updateProfile({ firstName, lastName }, controller.signal);
      if (controller.signal.aborted) return;
      if (!updated?.firstName || !updated.lastName) throw new Error("Unable to confirm the profile update.");
      setProfile(updated);
      setFormValues(updated);
      setStatusMessage("Your name has been saved.");
    } catch (error) {
      if (!controller.signal.aborted) setFormError(error.message || "Unable to save your name.");
    } finally {
      if (!controller.signal.aborted) setSaving(false);
    }
  };

  const resetChanges = () => {
    setFormValues(profile);
    setFormError("");
    setStatusMessage("");
  };

  return (
    <div className="admin-dashboard" data-admin-theme={theme}>
      <AdminSidebar />
      <main className="admin-main">
        <header className="admin-topbar">
          <div className="admin-breadcrumb"><span>Workspace</span><span className="admin-breadcrumb-separator">/</span><strong>Settings</strong></div>
          <div className="admin-topbar-right"><div className="admin-avatar" aria-label="Admin profile">{profile ? (profile.firstName[0] + profile.lastName[0]).toUpperCase() : "—"}</div></div>
        </header>

        <div className="admin-content">
          <section className="admin-welcome">
            <div><p className="admin-eyebrow">ADMINISTRATION</p><h1>Settings</h1><p className="admin-welcome-copy">Manage your profile and Admin workspace appearance.</p></div>
          </section>

          <form className="admin-settings-form" onSubmit={saveProfile}>
            <div className="admin-settings-grid">
            <section className="admin-panel admin-settings-section" aria-labelledby="admin-settings-general-title">
              <div className="admin-panel-heading"><div><h2 id="admin-settings-general-title">General Settings</h2><p>Read-only platform information.</p></div></div>
              <div className="admin-settings-fields">
                <label className="admin-settings-field">Platform name<input readOnly value="JobRecruit" /></label>
                <label className="admin-settings-field">Platform description<textarea readOnly rows="3" value="A job recruitment and applicant tracking platform." /></label>
              </div>
            </section>

            <section className="admin-panel admin-settings-section" aria-labelledby="admin-settings-account-title">
              <div className="admin-panel-heading"><div><h2 id="admin-settings-account-title">Account Settings</h2><p>Update the name on your account.</p></div></div>
              {loadFailed ? (
                <div className="admin-settings-feedback error" role="alert">
                  Unable to load your profile. <button type="button" className="admin-settings-reset" onClick={() => {
                    setLoadFailed(false);
                    setAttempt((previous) => previous + 1);
                  }}>Retry</button>
                </div>
              ) : !profile ? (
                <p className="admin-settings-footnote" role="status">Loading profile…</p>
              ) : (
                <div className="admin-settings-fields">
                  <label className="admin-settings-field">First name <span aria-hidden="true">*</span>
                    <input required maxLength={100} autoComplete="given-name" disabled={saving} value={formValues.firstName} onChange={(event) => updateField("firstName", event.target.value)} />
                  </label>
                  <label className="admin-settings-field">Last name <span aria-hidden="true">*</span>
                    <input required maxLength={100} autoComplete="family-name" disabled={saving} value={formValues.lastName} onChange={(event) => updateField("lastName", event.target.value)} />
                  </label>
                  <label className="admin-settings-field">Email<input readOnly type="email" value={profile.email} /></label>
                </div>
              )}
            </section>

            <section className="admin-panel admin-settings-section" aria-labelledby="admin-settings-appearance-title">
              <div className="admin-panel-heading"><div><h2 id="admin-settings-appearance-title">Appearance</h2><p>Choose a theme for the Admin workspace.</p></div></div>
              <div className="admin-settings-theme-preview">
                <div><strong>{theme === "light" ? "Light theme selected" : "Dark theme selected"}</strong><span>The selected theme applies to all Admin workspace pages during this session.</span></div>
                <div className="admin-settings-theme-controls" role="group" aria-label="Admin workspace theme">
                  <button type="button" className={theme === "light" ? "selected" : ""} aria-pressed={theme === "light"} onClick={() => setTheme("light")}>Light</button>
                  <button type="button" className={theme === "dark" ? "selected" : ""} aria-pressed={theme === "dark"} onClick={() => setTheme("dark")}>Dark</button>
                </div>
              </div>
            </section>

            <section className="admin-panel admin-settings-section" aria-labelledby="admin-settings-system-title">
              <div className="admin-panel-heading"><div><h2 id="admin-settings-system-title">System Information</h2><p>Values verifiable from the frontend project.</p></div></div>
              <dl className="admin-settings-details">
                <div><dt>Application version</dt><dd>{version}</dd></div>
                <div><dt>Version source</dt><dd>frontend/package.json</dd></div>
              </dl>
            </section>
          </div>
          <div className="admin-settings-actions">
            <p className="admin-settings-required-note">* Required fields</p>
            <div><button className="admin-settings-apply" type="submit" disabled={!profile || saving}>{saving ? "Saving…" : "Save name"}</button><button className="admin-settings-reset" type="button" disabled={!profile || saving} onClick={resetChanges}>Discard changes</button></div>
          </div>
          {formError && <p className="admin-settings-feedback error" role="alert">{formError}</p>}
          {statusMessage && <p className="admin-settings-feedback success" role="status" aria-live="polite">{statusMessage}</p>}
          </form>

          <footer className="admin-footer">© 2026 JobRecruit <span>•</span> Admin settings</footer>
        </div>
      </main>
    </div>
  );
}

export default AdminSettings;
