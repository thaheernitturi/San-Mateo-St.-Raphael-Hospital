import { useEffect, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { useAuth } from "../context/AuthContext";

export default function AuthPage({
  initialMode,
  defaultRole = "patient",
  embedded = false,
}) {
  const [params] = useSearchParams();
  const resolvedMode =
    initialMode === "signup" || initialMode === "login"
      ? initialMode
      : params.get("mode") === "signup"
        ? "signup"
        : "login";

  const [mode, setMode] = useState(resolvedMode);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [role, setRole] = useState(defaultRole);
  const [specialization, setSpecialization] = useState("");
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const { login, signup, user } = useAuth();
  const navigate = useNavigate();

  function routeByRole(nextUser) {
    if (nextUser?.role === "doctor") {
      navigate("/doctor", { replace: true });
    } else {
      navigate("/patient", { replace: true });
    }
  }

  useEffect(() => {
    if (user) {
      routeByRole(user);
    }
  }, [user]);

  useEffect(() => {
    setMode(resolvedMode);
  }, [resolvedMode]);

  useEffect(() => {
    if (defaultRole === "doctor" || defaultRole === "patient") {
      setRole(defaultRole);
    }
  }, [defaultRole]);

  async function handleSubmit(e) {
    e.preventDefault();
    setError("");
    setSubmitting(true);

    try {
      const authenticatedUser =
        mode === "login"
          ? await login(email, password)
          : await signup({ name, email, password, role, specialization });

      routeByRole(authenticatedUser);
    } catch (err) {
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  }

  const cardContent = (
    <div
      className={embedded ? "" : "glass-panel"}
      style={{
        width: "100%",
        maxWidth: embedded ? "100%" : 440,
        padding: embedded ? 0 : 32,
      }}
    >
      {!embedded && (
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 20 }}>
          <span style={{ fontSize: 13, color: "var(--text-muted)" }}>San Mateo St. Raphael Hospital</span>
          <Link to="/" style={{ fontSize: 13, color: "var(--accent)", textDecoration: "none" }}>
            Home
          </Link>
        </div>
      )}

      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8, marginBottom: 24 }}>
        <button
          type="button"
          onClick={() => setMode("login")}
          className={mode === "login" ? "glass-btn-primary" : "glass-btn-secondary"}
        >
          Login
        </button>
        <button
          type="button"
          onClick={() => setMode("signup")}
          className={mode === "signup" ? "glass-btn-primary" : "glass-btn-secondary"}
        >
          Sign Up
        </button>
      </div>

      <form onSubmit={handleSubmit} style={{ display: "flex", flexDirection: "column", gap: 14 }}>
        {mode === "signup" && (
          <>
            <div>
              <label style={{ display: "block", fontSize: 13, marginBottom: 6 }}>Full Name</label>
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="glass-input"
                placeholder="Enter your full name"
              />
            </div>

            <div>
              <label style={{ display: "block", fontSize: 13, marginBottom: 6 }}>Account Role</label>
              <select
                value={role}
                onChange={(e) => setRole(e.target.value)}
                className="glass-input"
              >
                <option value="patient">Patient</option>
                <option value="doctor">Doctor</option>
              </select>
            </div>

            {role === "doctor" && (
              <div>
                <label style={{ display: "block", fontSize: 13, marginBottom: 6 }}>Specialization</label>
                <input
                  type="text"
                  value={specialization}
                  onChange={(e) => setSpecialization(e.target.value)}
                  className="glass-input"
                  placeholder="Cardiology, Internal Medicine..."
                />
              </div>
            )}
          </>
        )}

        <div>
          <label style={{ display: "block", fontSize: 13, marginBottom: 6 }}>Email Address</label>
          <input
            type="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className="glass-input"
            placeholder="name@example.com"
          />
        </div>

        <div>
          <label style={{ display: "block", fontSize: 13, marginBottom: 6 }}>Password</label>
          <input
            type="password"
            required
            minLength={6}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            className="glass-input"
            placeholder="Enter password"
          />
        </div>

        {error && (
          <p style={{ margin: 0, color: "#dc2626", fontSize: 13 }}>{error}</p>
        )}

        <button type="submit" disabled={submitting} className="glass-btn-primary" style={{ marginTop: 6 }}>
          {submitting ? "Please wait..." : mode === "login" ? "Continue to Portal" : "Create Account"}
        </button>
      </form>
    </div>
  );

  if (embedded) {
    return cardContent;
  }

  return (
    <main style={{ minHeight: "100vh", display: "grid", placeItems: "center", padding: 24 }}>
      {cardContent}
    </main>
  );
}