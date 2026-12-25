import { Link } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import { Card, PageHead } from "../components/ui";
import DayScene from "../components/DayScene";
import { cap } from "../lib/format";

const initials = (name: string) => name.split(" ").filter(Boolean).map((part) => part[0]).slice(0, 2).join("").toUpperCase();

export default function ProfilePage() {
  const { user } = useAuth();
  if (!user) return null;
  const role = user.role === "CEO" || user.role === "HR" ? user.role : cap(user.role);
  const start = user.workStartTime?.slice(0, 5) || "09:00";
  const end = user.workEndTime?.slice(0, 5) || "18:00";
  const born = user.dateOfBirth ? new Date(`${user.dateOfBirth}T00:00:00`).toLocaleDateString(undefined, { day: "numeric", month: "long" }) : "Not added";
  const rows: [string, string][] = [
    ["Employee code", user.employeeCode],
    ["Access role", role],
    ["Job title", user.designation || "Not added"],
    ["Birthday", born],
    ["Reports to", user.managerId ? "Manager assigned" : "No manager assigned"],
    ["WhatsApp number", user.phone || "Not added"],
  ];

  return (
    <>
      <PageHead title="My profile" sub="Your work identity, as your team sees it" />
      <div className="profile">
        <section className="badge" data-r aria-label="Employee badge">
          <span className="badge-strap" aria-hidden="true" />
          <div className="badge-card">
            <span className="badge-slot" aria-hidden="true" />
            <div className="badge-art">
              <DayScene variant="band" />
              <span className="badge-face">{initials(user.fullName)}</span>
            </div>
            <h2>{user.fullName}</h2>
            <p>{user.designation || role}</p>
            <div className="badge-foot"><img src="/marcamor-mark.png" width="30" height="25" alt="Marcamor" /><b>{user.employeeCode}</b></div>
          </div>
        </section>
        <div>
          <Card>
            <h3>Details</h3>
            <dl className="facts">
              <div><dt>Work email</dt><dd><a href={`mailto:${user.email}`}>{user.email}</a></dd></div>
              {rows.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}
            </dl>
          </Card>
          <Card>
            <div className="card-row"><h3>Working hours</h3><b className="hours">{start} – {end}</b></div>
            <p className="mute">Your attendance is recorded against this shift. HR can change it for you.</p>
            <div className="row profile-links"><Link to="/attendance" className="btn">Open attendance</Link><Link to="/preferences" className="btn">Preferences</Link><Link to="/security" className="btn">Account security</Link></div>
          </Card>
        </div>
      </div>
    </>
  );
}
