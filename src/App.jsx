import { useEffect, useState } from "react";
import { supabase } from "./supabaseClient";
import "./App.css";

/* ── Category config ── */
const CATEGORIES = ["Bug Report", "Feature Request", "General", "Complaint", "Praise", "Other"];

const CATEGORY_BADGE = {
  "Bug Report":      "badge-red",
  "Feature Request": "badge-purple",
  "General":         "badge-gray",
  "Complaint":       "badge-yellow",
  "Praise":          "badge-green",
  "Other":           "badge-gray",
};

const CATEGORY_EMOJI = {
  "Bug Report": "🐛", "Feature Request": "✨", "General": "💬",
  "Complaint": "⚠️", "Praise": "🎉", "Other": "📝",
};

/* ── Helpers ── */
function timeAgo(dateStr) {
  const diff = (Date.now() - new Date(dateStr)) / 1000;
  if (diff < 60)    return "just now";
  if (diff < 3600)  return `${Math.floor(diff / 60)}m ago`;
  if (diff < 86400) return `${Math.floor(diff / 3600)}h ago`;
  return `${Math.floor(diff / 86400)}d ago`;
}

/* ── Toast ── */
function Toast({ message, onClose }) {
  useEffect(() => {
    const t = setTimeout(onClose, 2800);
    return () => clearTimeout(t);
  }, [onClose]);
  return <div className="toast">✓ {message}</div>;
}

/* ─────────────────────────────────────────
   PUBLIC: Feedback Submission Page
───────────────────────────────────────── */
function FeedbackPage({ onLoginSuccess }) {
  const [message,   setMessage]   = useState("");
  const [category,  setCategory]  = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [toast,     setToast]     = useState(null);
  const [showLogin, setShowLogin] = useState(false);

  const [email,    setEmail]    = useState("");
  const [password, setPassword] = useState("");
  const [logging,  setLogging]  = useState(false);

  async function submitFeedback(e) {
    e.preventDefault();
    setSubmitting(true);
    const { error } = await supabase.from("feedback").insert([{ message, category }]);
    setSubmitting(false);
    if (!error) {
      setToast("Feedback submitted — thank you!");
      setMessage("");
      setCategory("");
    } else {
      setToast("Error: " + error.message);
    }
  }

  async function signIn(e) {
    e.preventDefault();
    setLogging(true);
    const { error } = await supabase.auth.signInWithPassword({ email, password });
    setLogging(false);
    if (error) setToast("Login failed: " + error.message);
    // onAuthStateChange in App will update session automatically
  }

  return (
    <div className="page">
      {toast && <Toast message={toast} onClose={() => setToast(null)} />}

      <div className="card feedback-card fade-in">
        {/* Logo */}
        <div className="logo-area">
          <div className="logo-icon">💬</div>
          <h1>Anonymous Feedback</h1>
          <p className="subtitle">Your voice matters — share honestly, no account needed.</p>
        </div>

        {/* Form */}
        <form className="feedback-form" onSubmit={submitFeedback}>
          <div className="form-group">
            <label className="form-label">Category</label>
            <select
              className="form-select form-input"
              value={category}
              onChange={e => setCategory(e.target.value)}
              required
            >
              <option value="" disabled>Select a category…</option>
              {CATEGORIES.map(c => (
                <option key={c} value={c}>{CATEGORY_EMOJI[c]} {c}</option>
              ))}
            </select>
          </div>

          <div className="form-group">
            <label className="form-label">Your Feedback</label>
            <textarea
              className="form-textarea"
              placeholder="Write your honest feedback here…"
              value={message}
              onChange={e => setMessage(e.target.value)}
              required
            />
          </div>

          <div className="feedback-submit-area">
            <button className="btn btn-primary" type="submit" disabled={submitting}>
              {submitting ? <span className="spinner" /> : "🚀"}
              {submitting ? "Submitting…" : "Submit Feedback"}
            </button>
          </div>
        </form>

        {/* Admin toggle */}
        <div className="feedback-footer">
          <p>Are you an admin?</p>
          <button className="admin-toggle-btn" onClick={() => setShowLogin(v => !v)}>
            {showLogin ? "Hide login ↑" : "Admin login →"}
          </button>

          {showLogin && (
            <form className="login-panel" onSubmit={signIn}>
              <h3>🔐 Admin Login</h3>
              <div className="form-group">
                <input
                  className="form-input"
                  type="email"
                  placeholder="admin@example.com"
                  value={email}
                  onChange={e => setEmail(e.target.value)}
                  required
                />
              </div>
              <div className="form-group">
                <input
                  className="form-input"
                  type="password"
                  placeholder="Password"
                  value={password}
                  onChange={e => setPassword(e.target.value)}
                  required
                />
              </div>
              <div className="login-actions">
                <button
                  type="button"
                  className="btn btn-ghost btn-sm"
                  onClick={() => setShowLogin(false)}
                >
                  Cancel
                </button>
                <button className="btn btn-primary btn-sm" type="submit" disabled={logging}>
                  {logging ? <span className="spinner" /> : null}
                  {logging ? "Logging in…" : "Login"}
                </button>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}

/* ─────────────────────────────────────────
   ADMIN: Dashboard
───────────────────────────────────────── */
function AdminDashboard({ session }) {
  const [feedbacks, setFeedbacks] = useState([]);
  const [loading,   setLoading]   = useState(true);
  const [filter,    setFilter]    = useState("All");
  const [reviewFilter, setReviewFilter] = useState("All");
  const [toast,     setToast]     = useState(null);

  useEffect(() => {
    fetchFeedback();

    const channel = supabase
      .channel("feedback-realtime")
      .on("postgres_changes", { event: "*", schema: "public", table: "feedback" }, fetchFeedback)
      .subscribe();

    return () => supabase.removeChannel(channel);
  }, []);

  async function fetchFeedback() {
    setLoading(true);
    const { data } = await supabase
      .from("feedback")
      .select("*")
      .order("created_at", { ascending: false });
    if (data) setFeedbacks(data);
    setLoading(false);
  }

  async function toggleReviewed(id, current) {
    await supabase.from("feedback").update({ is_reviewed: !current }).eq("id", id);
    setToast(current ? "Marked as unreviewed" : "Marked as reviewed ✓");
    fetchFeedback();
  }

  async function deleteFeedback(id) {
    if (!confirm("Delete this feedback? This cannot be undone.")) return;
    await supabase.from("feedback").delete().eq("id", id);
    setToast("Feedback deleted");
    fetchFeedback();
  }

  async function signOut() {
    await supabase.auth.signOut();
  }

  /* Stats */
  const total    = feedbacks.length;
  const reviewed = feedbacks.filter(f => f.is_reviewed).length;
  const pending  = total - reviewed;

  /* Filter */
  const visible = feedbacks.filter(f => {
    const catOk = filter === "All" || f.category === filter;
    const revOk = reviewFilter === "All"
      || (reviewFilter === "Reviewed"   &&  f.is_reviewed)
      || (reviewFilter === "Pending"    && !f.is_reviewed);
    return catOk && revOk;
  });

  /* Categories present */
  const usedCategories = ["All", ...new Set(feedbacks.map(f => f.category).filter(Boolean))];

  return (
    <div className="admin-layout">
      {toast && <Toast message={toast} onClose={() => setToast(null)} />}

      {/* Nav */}
      <nav className="admin-nav">
        <div className="nav-brand">
          <div className="nav-icon">💬</div>
          <span className="nav-title">FeedbackBox</span>
          <span className="admin-badge">Admin</span>
        </div>
        <div className="nav-actions">
          <span style={{ fontSize: 13, color: "var(--text)" }}>
            {session.user.email}
          </span>
          <button className="btn btn-ghost btn-sm" onClick={signOut}>
            Sign Out
          </button>
        </div>
      </nav>

      {/* Body */}
      <div className="admin-body">

        {/* Stats */}
        <div className="stats-row fade-in">
          <div className="stat-card">
            <span className="stat-label">Total Feedback</span>
            <span className="stat-value accent">{total}</span>
          </div>
          <div className="stat-card">
            <span className="stat-label">Reviewed</span>
            <span className="stat-value success">{reviewed}</span>
          </div>
          <div className="stat-card">
            <span className="stat-label">Pending Review</span>
            <span className="stat-value warning">{pending}</span>
          </div>
          <div className="stat-card">
            <span className="stat-label">Categories</span>
            <span className="stat-value">{new Set(feedbacks.map(f=>f.category).filter(Boolean)).size}</span>
          </div>
        </div>

        {/* Toolbar */}
        <div className="toolbar">
          <h2>All Feedback</h2>
          <select
            className="filter-select"
            value={filter}
            onChange={e => setFilter(e.target.value)}
          >
            {usedCategories.map(c => <option key={c}>{c}</option>)}
          </select>
          <select
            className="filter-select"
            value={reviewFilter}
            onChange={e => setReviewFilter(e.target.value)}
          >
            {["All", "Pending", "Reviewed"].map(r => <option key={r}>{r}</option>)}
          </select>
          <button className="btn btn-ghost btn-sm" onClick={fetchFeedback}>
            ↻ Refresh
          </button>
        </div>

        {/* Grid */}
        {loading ? (
          <div style={{ textAlign: "center", padding: "60px 0" }}>
            <div className="spinner" style={{ width: 32, height: 32, margin: "0 auto" }} />
          </div>
        ) : (
          <div className="feedback-grid">
            {visible.length === 0 ? (
              <div className="empty-state">
                <div className="empty-icon">📭</div>
                <p>No feedback found for the selected filters.</p>
              </div>
            ) : (
              visible.map(item => (
                <div
                  key={item.id}
                  className={`fb-card${item.is_reviewed ? " reviewed" : ""}`}
                >
                  {/* Header */}
                  <div className="fb-header">
                    <div className="fb-meta">
                      {item.category && (
                        <span className={`badge ${CATEGORY_BADGE[item.category] || "badge-gray"}`}>
                          {CATEGORY_EMOJI[item.category]} {item.category}
                        </span>
                      )}
                      <span className={`badge ${item.is_reviewed ? "badge-green" : "badge-yellow"}`}>
                        {item.is_reviewed ? "✓ Reviewed" : "⏳ Pending"}
                      </span>
                    </div>
                  </div>

                  {/* Message */}
                  <p className="fb-message">{item.message}</p>

                  {/* Time + actions */}
                  <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: 8 }}>
                    <span className="fb-time">
                      🕐 {item.created_at ? timeAgo(item.created_at) : "—"}
                    </span>
                    <div className="fb-actions">
                      <button
                        className={`btn btn-sm ${item.is_reviewed ? "btn-ghost" : "btn-success"}`}
                        onClick={() => toggleReviewed(item.id, item.is_reviewed)}
                      >
                        {item.is_reviewed ? "Mark Unread" : "✓ Review"}
                      </button>
                      <button
                        className="btn btn-sm btn-danger"
                        onClick={() => deleteFeedback(item.id)}
                      >
                        🗑 Delete
                      </button>
                    </div>
                  </div>
                </div>
              ))
            )}
          </div>
        )}
      </div>
    </div>
  );
}

/* ─────────────────────────────────────────
   ROOT APP
───────────────────────────────────────── */
export default function App() {
  const [session, setSession] = useState(undefined); // undefined = loading

  useEffect(() => {
    supabase.auth.getSession().then(({ data: { session } }) => setSession(session));
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_e, s) => setSession(s));
    return () => subscription.unsubscribe();
  }, []);

  if (session === undefined) {
    return (
      <div className="page">
        <div className="spinner" style={{ width: 36, height: 36 }} />
      </div>
    );
  }

  return session
    ? <AdminDashboard session={session} />
    : <FeedbackPage />;
}