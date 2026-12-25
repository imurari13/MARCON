import { useState, type FormEvent } from "react";
import { useAuth } from "../context/AuthContext";
import { apiRequest } from "../services/api";
import DayScene from "../components/DayScene";
import PasswordInput from "../components/PasswordInput";

export default function ChangePasswordPage() {
  const { refresh } = useAuth();
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  async function submit(event: FormEvent) {
    event.preventDefault(); setError(""); setBusy(true);
    try { await apiRequest("/auth/change-password", { method: "POST", body: JSON.stringify({ currentPassword, newPassword }) }); await refresh(); }
    catch (e) { setError(e instanceof Error ? e.message : "Unable to change password"); } finally { setBusy(false); }
  }
  return <main className="password-page"><DayScene start="09:00" end="18:00" town={{ total: 96, lit: 58 }} /><section className="auth-card"><form onSubmit={submit}><h2>Choose a new password</h2><p className="sub">For security, replace your temporary password before continuing.</p><label>Current password<PasswordInput required autoComplete="current-password" value={currentPassword} onChange={(e) => setCurrentPassword(e.target.value)} /></label><label>New password<PasswordInput required minLength={12} autoComplete="new-password" value={newPassword} onChange={(e) => setNewPassword(e.target.value)} /></label>{error && <p className="form-error" role="alert">{error}</p>}<button className="btn primary wide" disabled={busy}>{busy ? "Saving…" : "Save new password"}</button></form></section></main>;
}
