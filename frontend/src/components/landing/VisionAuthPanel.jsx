import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useAuth } from "../../context/AuthContext";
import "./VisionAuthPanel.css";

export default function VisionAuthPanel({ mode = "login", onChangeMode, onClose }) {
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [role, setRole] = useState("patient");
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

  return (
    <div className="vision-auth-wrap">
      <div className="vision-auth-card">
        <div className="vision-auth-header">
          <div>
            <p className="vision-auth-hospital">San Mateo St. Raphael</p>
            <h1 className="vision-auth-title">{mode === "login" ? "Login" : "Sign Up"}</h1>
          </div>

          <button type="button" onClick={onClose} className="vision-auth-close">
            Close
          </button>
        </div>

        <div className="vision-auth-tabs">
          <button
            type="button"
            onClick={() => onChangeMode("login")}
            className={`vision-auth-tab ${mode === "login" ? "is-active" : ""}`}
          >
            Login
          </button>
          <button
            type="button"
            onClick={() => onChangeMode("signup")}
            className={`vision-auth-tab ${mode === "signup" ? "is-active" : ""}`}
          >
            Sign Up
          </button>
        </div>

        <form onSubmit={handleSubmit} className="vision-auth-form">
          {mode === "signup" && (
            <>
              <div>
                <label className="vision-auth-label">Full Name</label>
                <input
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="vision-auth-input"
                  placeholder="Enter your full name"
                />
              </div>

              <div>
                <label className="vision-auth-label">Account Role</label>
                <select
                  value={role}
                  onChange={(e) => setRole(e.target.value)}
                  className="vision-auth-input"
                >
                  <option value="patient">Patient</option>
                  <option value="doctor">Doctor</option>
                </select>
              </div>

              {role === "doctor" && (
                <div>
                  <label className="vision-auth-label">Department / Specialty</label>
                  <input
                    type="text"
                    value={specialization}
                    onChange={(e) => setSpecialization(e.target.value)}
                    className="vision-auth-input"
                    placeholder="Enter specialty"
                  />
                </div>
              )}
            </>
          )}

          <div>
            <label className="vision-auth-label">Email</label>
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="vision-auth-input"
              placeholder="name@example.com"
            />
          </div>

          <div>
            <label className="vision-auth-label">Password</label>
            <input
              type="password"
              required
              minLength={6}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="vision-auth-input"
              placeholder="Enter password"
            />
          </div>

          {error && <p className="vision-auth-error">{error}</p>}

          <button type="submit" disabled={submitting} className="vision-auth-submit">
            {submitting ? "Please wait..." : mode === "login" ? "Login" : "Sign Up"}
          </button>
        </form>
      </div>
    </div>
  );
}