import { useState } from "react";
import VisionHospitalLanding from "../components/landing/VisionHospitalLanding";
import VisionAuthPanel from "../components/landing/VisionAuthPanel";
import "./LandingPage.css";

export default function LandingPage() {
  const [authMode, setAuthMode] = useState(null);

  function handleOpenAuth(mode) {
    setAuthMode(mode);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  return (
    <main className="landing-page-root">
      {authMode ? (
        <>
          <header className="landing-auth-header">
            <div className="landing-auth-header-inner">
              <button
                type="button"
                onClick={() => setAuthMode(null)}
                className="landing-brand-btn"
              >
                San Mateo St. Raphael
              </button>

              <button
                type="button"
                onClick={() => setAuthMode(null)}
                className="landing-back-btn"
              >
                Back
              </button>
            </div>
          </header>

          <VisionAuthPanel
            mode={authMode}
            onChangeMode={setAuthMode}
            onClose={() => setAuthMode(null)}
          />
        </>
      ) : (
        <VisionHospitalLanding
          onOpenAuth={handleOpenAuth}
          onResetView={() => setAuthMode(null)}
        />
      )}
    </main>
  );
}