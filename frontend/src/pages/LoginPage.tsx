import { useLayoutEffect, useRef, useState, type FormEvent } from "react";
import { gsap } from "gsap";
import { useAuth } from "../context/AuthContext";
import { reduced } from "../lib/gsap";
import DayScene from "../components/DayScene";
import PasswordInput from "../components/PasswordInput";

export default function LoginPage() {
  const { login, verifyMfa } = useAuth();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [organization, setOrganization] = useState("default");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [mfa, setMfa] = useState(false);
  const [code, setCode] = useState("");
  const root = useRef<HTMLDivElement>(null);
  const form = useRef<HTMLFormElement>(null);

  useLayoutEffect(() => {
    if (reduced()) return;
    // Only movement, never opacity: an interrupted intro must not hide the login fields.
    const ctx = gsap.context(() => {
      gsap.from(".login-copy > *", { y: 28, duration: 0.9, ease: "expo.out", stagger: 0.08 });
      gsap.from(".auth-card", { y: 36, duration: 0.9, ease: "expo.out", clearProps: "transform" });
    }, root);
    return () => ctx.revert();
  }, []);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setError(""); setBusy(true);
    try { setMfa(await login(email.trim(), password, organization.trim().toLowerCase() || "default")); }
    catch (err) {
      setError(err instanceof Error ? err.message : "Unable to sign in");
      if (form.current && !reduced()) gsap.fromTo(form.current, { x: -14 }, { x: 0, duration: 0.8, ease: "elastic.out(1,0.2)" });
    } finally { setBusy(false); }
  }
  async function submitMfa(e: FormEvent) { e.preventDefault(); setError(""); setBusy(true); try { await verifyMfa(code); } catch (err) { setError(err instanceof Error ? err.message : "Unable to verify code"); } finally { setBusy(false); } }
  return (
    <main className="login" ref={root}>
      <DayScene start="09:00" end="18:00" town={{ total: 96, lit: 58 }} />
      <section className="login-copy">
        <img src="/marcamor-logo.png" width="197" height="46" alt="Marcamor" />
        <h1>Your whole workday, in one place.</h1>
        <p>Attendance, leave, payroll and your team, together in MarcOn.</p>
      </section>
      <section className="login-form">
        <div className="auth-card">
          <form ref={form} onSubmit={mfa ? submitMfa : submit}>
            <h2>{mfa ? "Verify your sign-in" : "Sign in to MarcOn"}</h2>
            <p className="sub">{mfa ? "Enter your six-digit authenticator code." : "Use the account your admin gave you."}</p>
            <label>Email<input type="email" autoComplete="username" required value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@company.com" /></label>
            <label>Organization<input autoComplete="organization" required value={organization} onChange={(e) => setOrganization(e.target.value.replace(/[^a-zA-Z0-9-]/g, "").toLowerCase())} placeholder="default" /></label>
            <label>Password<PasswordInput autoComplete="current-password" required value={password} onChange={(e) => setPassword(e.target.value)} placeholder="••••••••••••" /></label>
            {mfa && <label>Authenticator code<input inputMode="numeric" autoComplete="one-time-code" required pattern="[0-9]{6}" maxLength={6} value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))} placeholder="123456" /></label>}
            {error && <p className="form-error" role="alert">{error}</p>}
            <button className="btn primary wide" disabled={busy}>{busy ? "Signing in…" : "Sign in"}</button>
          </form>
        </div>
      </section>
    </main>
  );
}
