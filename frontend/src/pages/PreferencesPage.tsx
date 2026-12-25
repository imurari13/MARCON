import { useEffect, useState } from "react";
import { Card, PageHead } from "../components/ui";
import { apiRequest } from "../services/api";
import { useAuth } from "../context/AuthContext";
import { useToast } from "../components/Toast";
import { DEFAULT_PREFERENCES, applyPreferences, readPreferences, type Festival, type Preferences, type Theme } from "../lib/prefs";

export default function PreferencesPage() {
  const { user, refresh } = useAuth();
  const toast = useToast();
  const [saving, setSaving] = useState(false);
  const [phone, setPhone] = useState(user?.phone ?? "");
  useEffect(() => { setPhone(user?.phone ?? ""); }, [user?.phone]);
  const save = async (body: { emailReminders?: boolean; whatsappReminders?: boolean; phone?: string | null }, done: string) => {
    setSaving(true);
    try { await apiRequest("/auth/me/preferences", { method: "PATCH", body: JSON.stringify(body) }); await refresh(); toast(done); }
    catch (error) { toast((error as Error).message, "bad"); }
    finally { setSaving(false); }
  };
  const [preferences, setPreferences] = useState<Preferences>(readPreferences);
  useEffect(() => { applyPreferences(preferences); }, [preferences]);
  const change = <K extends keyof Preferences>(name: K, value: Preferences[K]) => setPreferences(p => ({ ...p, [name]: value }));
  return <><PageHead title="Your interface" sub="Choose the workspace that helps you work best. These preferences stay on this device." /><div className="preference-grid">
    <Card><h3>Color atmosphere</h3><p className="mute">Pick a visual mode that feels comfortable for a full workday.</p><div className="choice-row">{(["midnight", "daylight", "calm"] as Theme[]).map(theme => <button key={theme} className={`choice-card ${preferences.theme === theme ? "selected" : ""}`} onClick={() => change("theme", theme)}><i className={`theme-swatch ${theme}`} /><b>{theme}</b><small>{theme === "midnight" ? "Dark and warm" : theme === "daylight" ? "Bright and clear" : "Cool and low-key"}</small></button>)}</div></Card>
    <Card><h3>Working rhythm</h3><div className="preference-options"><label><span><b>Seasonal atmosphere</b><small>Christmas snow, Diwali glow, or the standard workspace.</small></span><select value={preferences.festival} onChange={e => change("festival", e.target.value as Festival)}><option value="christmas">Christmas</option><option value="diwali">Diwali</option><option value="standard">Standard</option></select></label><label><span><b>3D home view</b><small>Show the live 3D view behind your pages. Turn it off on older computers.</small></span><input type="checkbox" checked={preferences.city} onChange={e => change("city", e.target.checked)} /></label><label><span><b>Compact layout</b><small>Fits more information into each screen.</small></span><input type="checkbox" checked={preferences.density === "compact"} onChange={e => change("density", e.target.checked ? "compact" : "comfortable")} /></label><label><span><b>Focus mode</b><small>Reduces decorative effects and visual noise.</small></span><input type="checkbox" checked={preferences.focusMode} onChange={e => change("focusMode", e.target.checked)} /></label><label><span><b>Reduce motion</b><small>Turns off non-essential animations.</small></span><input type="checkbox" checked={preferences.reduceMotion} onChange={e => change("reduceMotion", e.target.checked)} /></label></div></Card>
    <Card className="channels"><h3>How MarcOn reaches you</h3><p className="mute">Shift reminders, meeting invitations, approvals and announcements arrive in the app, by email and on WhatsApp. Choose what you want.</p><div className="preference-options">
      <label><span><b>In the app</b><small>Always on — the bell shows what’s new.</small></span><input type="checkbox" checked disabled readOnly /></label>
      <label><span><b>Email</b><small>Sent to {user?.email ?? "your work email"}.</small></span><input type="checkbox" disabled={saving || !user} checked={user?.emailReminders !== false} onChange={e => void save({ emailReminders: e.target.checked }, e.target.checked ? "Email notifications on" : "Email notifications off")} /></label>
      <label><span><b>WhatsApp</b><small>{user?.phone ? `Sending to ${user.phone}.` : "Add your number below to turn this on."}</small></span><input type="checkbox" disabled={saving || !user?.phone} checked={Boolean(user?.phone) && user?.whatsappReminders !== false} onChange={e => void save({ whatsappReminders: e.target.checked }, e.target.checked ? "WhatsApp notifications on" : "WhatsApp notifications off")} /></label>
    </div>
    <form className="phone-row" onSubmit={e => { e.preventDefault(); void save({ phone: phone.trim() || null }, phone.trim() ? "WhatsApp number saved" : "WhatsApp number removed"); }}>
      <label>WhatsApp number<input inputMode="tel" autoComplete="tel" placeholder="+91 98765 43210" value={phone} onChange={e => setPhone(e.target.value)} maxLength={32} /></label>
      <button className="btn primary" disabled={saving || phone.trim() === (user?.phone ?? "")}>{saving ? "Saving…" : "Save number"}</button>
    </form></Card>
    <Card className="preference-help"><h3>Role & access</h3><p>Your job title—such as Designer or Brand Manager—describes how colleagues find you. Administrative access remains tied to your protected account role, so title changes can’t expose sensitive HR or payroll controls.</p><button className="btn" onClick={() => setPreferences(DEFAULT_PREFERENCES)}>Reset interface choices</button></Card>
  </div></>;
}
