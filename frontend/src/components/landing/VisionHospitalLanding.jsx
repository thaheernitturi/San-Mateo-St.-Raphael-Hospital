import { useEffect, useMemo, useRef, useState } from "react";
import hospitalImg from "../../assets/hospital.png";
import "./VisionHospitalLanding.css";

const DOCTORS_LIST = [
  {
    id: "marcus",
    name: "Dr. Marcus",
    fullName: "Dr. Marcus Vance, MD",
    specialty: "Internal Medicine",
    experience: "14+ years in acute internal medicine and chronic care management",
    education: "MD, Johns Hopkins University School of Medicine",
    email: "marcus@gmail.com",
    image: new URL("../../assets/doctors/marcus.jpeg", import.meta.url).href,
  },
  {
    id: "chase",
    name: "Dr. Chase",
    fullName: "Dr. Robert Chase, MBBS, FCCM",
    specialty: "Intensive Care",
    experience: "11+ years in critical care and multi-organ ICU stabilization",
    education: "MBBS, University of Melbourne · Critical Care Fellowship",
    email: "chase@gmail.com",
    image: new URL("../../assets/doctors/chase.jpeg", import.meta.url).href,
  },
  {
    id: "james",
    name: "Dr. James",
    fullName: "Dr. James Wilson, MD, PhD",
    specialty: "Oncology",
    experience: "16+ years in medical oncology and targeted cancer therapies",
    education: "MD, PhD, Columbia University Vagelos College of Physicians and Surgeons",
    email: "james@gmail.com",
    image: new URL("../../assets/doctors/james.jpeg", import.meta.url).href,
  },
  {
    id: "house",
    name: "Dr. House",
    fullName: "Dr. Gregory House, MD",
    specialty: "Diagnostic Medicine",
    experience: "18+ years in complex clinical diagnostics and infectious diseases",
    education: "MD, Johns Hopkins University School of Medicine",
    email: "house@gmail.com",
    image: new URL("../../assets/doctors/House.jpeg", import.meta.url).href,
  },
  {
    id: "morgan",
    name: "Dr. Morgan",
    fullName: "Dr. Morgan Reznick, MD, FACS",
    specialty: "General Surgery",
    experience: "9+ years in emergency and minimally invasive general surgery",
    education: "MD, Mount Sinai School of Medicine",
    email: "morgan@gmail.com",
    image: new URL("../../assets/doctors/morgan.jpeg", import.meta.url).href,
  },
  {
    id: "alex",
    name: "Dr. Alex",
    fullName: "Dr. Alex Karev, MD, FAAP",
    specialty: "Pediatric Surgery",
    experience: "10+ years in pediatric and neonatal surgical care",
    education: "MD, University of Iowa Carver College of Medicine",
    email: "alex@gmail.com",
    image: new URL("../../assets/doctors/alex.jpeg", import.meta.url).href,
  },
  {
    id: "audrey",
    name: "Dr. Audrey",
    fullName: "Dr. Audrey Lim, MD, FACS",
    specialty: "Cardiothoracic Surgery",
    experience: "12+ years in adult cardiac reconstruction and thoracic surgery",
    education: "MD, Stanford University School of Medicine",
    email: "audrey@gmail.com",
    image: new URL("../../assets/doctors/audrey.jpg", import.meta.url).href,
  },
  {
    id: "claire",
    name: "Dr. Claire",
    fullName: "Dr. Claire Browne, MD, FACS",
    specialty: "Trauma Surgery",
    experience: "8+ years in acute trauma resuscitation and surgical recovery",
    education: "MD, University of California, San Francisco (UCSF)",
    email: "claire@gmail.com",
    image: new URL("../../assets/doctors/claire.jpg", import.meta.url).href,
  },
  {
    id: "neil",
    name: "Dr. Neil",
    fullName: "Dr. Neil Melendez, MD, FACS",
    specialty: "Cardiothoracic Surgery",
    experience: "13+ years in cardiothoracic surgery and post-operative recovery",
    education: "MD, University of Michigan Medical School",
    email: "neil@gmail.com",
    image: new URL("../../assets/doctors/neil.jpeg", import.meta.url).href,
  },
  {
    id: "shaun",
    name: "Dr. Shaun",
    fullName: "Dr. Shaun Murphy, MD",
    specialty: "Surgical Residency",
    experience: "6+ years in surgical diagnostics, imaging correlation, and inpatient care",
    education: "MD, San Jose St. Bonaventure Medical School",
    email: "shaun@gmail.com",
    image: new URL("../../assets/doctors/shaun.jpeg", import.meta.url).href,
  },
];

const SERVICES_LIST = [
  {
    id: "icu",
    name: "ICU",
    description: "Continuous critical care monitoring and life-support management.",
    image: new URL("../../assets/services/ICU.jpg", import.meta.url).href,
  },
  {
    id: "operation-theatres",
    name: "Operation theatres",
    description: "Equipped surgical suites for planned and emergency procedures.",
    image: new URL("../../assets/services/OT.jpg", import.meta.url).href,
  },
  {
    id: "pharmacy",
    name: "Pharmacy",
    description: "In-house medication dispensing and adherence support.",
    image: new URL("../../assets/services/Pharmacy.jpg", import.meta.url).href,
  },
  {
    id: "laboratory",
    name: "Laboratory",
    description: "Clinical diagnostics, blood panels, and pathology testing.",
    image: new URL("../../assets/services/lab.jpg", import.meta.url).href,
  },
  {
    id: "mri-ct-scan",
    name: "MRI and CT scan",
    description: "High-resolution cross-sectional imaging and neuro-body scans.",
    image: new URL("../../assets/services/MRI.jpg", import.meta.url).href,
  },
];

function DepartmentLogo({ index }) {
  return (
    <span className="vision-dept-logo" aria-hidden="true">
      <svg
        viewBox="0 0 24 24"
        width="20"
        height="20"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        {index % 3 === 0 && (
          <>
            <path d="M12 5v14" />
            <path d="M5 12h14" />
          </>
        )}
        {index % 3 === 1 && <path d="M3 12h4l2-5 4 10 2-5h6" />}
        {index % 3 === 2 && (
          <>
            <circle cx="12" cy="12" r="8" />
            <path d="M12 8v8" />
            <path d="M8 12h8" />
          </>
        )}
      </svg>
    </span>
  );
}

export default function VisionHospitalLanding({ onOpenAuth, onResetView }) {
  const [flippedIds, setFlippedIds] = useState({});
  const [selectedDept, setSelectedDept] = useState("");
  const landingRef = useRef(null);
  const heroMediaRef = useRef(null);
  const heroTextRef = useRef(null);

  const departments = useMemo(() => {
    const grouped = new Map();
    for (const doc of DOCTORS_LIST) {
      if (!grouped.has(doc.specialty)) {
        grouped.set(doc.specialty, {
          name: doc.specialty,
          doctors: [],
        });
      }
      grouped.get(doc.specialty).doctors.push(doc.name);
    }
    return Array.from(grouped.values());
  }, []);

  useEffect(() => {
    const root = landingRef.current;
    if (!root) return;

    const prefersReducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const revealEls = Array.from(root.querySelectorAll("[data-reveal]"));

    if (prefersReducedMotion) {
      revealEls.forEach((el) => el.classList.add("is-visible"));
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            entry.target.classList.add("is-visible");
            observer.unobserve(entry.target);
          }
        });
      },
      {
        threshold: 0.12,
        rootMargin: "0px 0px -48px 0px",
      }
    );

    revealEls.forEach((el) => observer.observe(el));

    let rafId = null;
    const updateHeroScroll = () => {
      rafId = null;
      const y = Math.max(0, window.scrollY);
      const progress = Math.min(1, y / 520);
      if (heroMediaRef.current) {
        const scale = 1 + progress * 0.06;
        const translateY = progress * 28;
        heroMediaRef.current.style.transform = `translate3d(0, ${translateY}px, 0) scale(${scale})`;
      }
      if (heroTextRef.current) {
        const textY = -progress * 22;
        const textOpacity = Math.max(0.25, 1 - progress * 0.65);
        heroTextRef.current.style.transform = `translate3d(0, ${textY}px, 0)`;
        heroTextRef.current.style.opacity = String(textOpacity);
      }
    };

    const onScroll = () => {
      if (rafId == null) {
        rafId = window.requestAnimationFrame(updateHeroScroll);
      }
    };

    updateHeroScroll();
    window.addEventListener("scroll", onScroll, { passive: true });

    return () => {
      observer.disconnect();
      window.removeEventListener("scroll", onScroll);
      if (rafId != null) {
        window.cancelAnimationFrame(rafId);
      }
    };
  }, []);

  function toggleDoctorFlip(id) {
    setFlippedIds((prev) => ({
      ...prev,
      [id]: !prev[id],
    }));
  }

  function handleNavAnchor(e, targetId) {
    e.preventDefault();
    if (onResetView) {
      onResetView();
    }
    const target = document.getElementById(targetId);
    if (target) {
      target.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  }

  return (
    <div ref={landingRef} className="vision-landing">
      <header className="vision-nav-wrap">
        <div className="vision-nav-inner">
          <button
            type="button"
            onClick={onResetView}
            className="vision-brand-btn"
          >
            San Mateo St. Raphael
          </button>

          <nav className="vision-nav-links">
            <a
              href="#overview"
              onClick={(e) => handleNavAnchor(e, "overview")}
              className="vision-nav-link"
            >
              Overview
            </a>
            <a
              href="#doctors"
              onClick={(e) => handleNavAnchor(e, "doctors")}
              className="vision-nav-link"
            >
              Doctors
            </a>
            <a
              href="#departments"
              onClick={(e) => handleNavAnchor(e, "departments")}
              className="vision-nav-link"
            >
              Departments
            </a>
            <a
              href="#services"
              onClick={(e) => handleNavAnchor(e, "services")}
              className="vision-nav-link"
            >
              Services
            </a>
          </nav>

          <div className="vision-nav-actions">
            <button
              type="button"
              onClick={() => onOpenAuth("login")}
              className="vision-glass-btn-light"
            >
              Login
            </button>
            <button
              type="button"
              onClick={() => onOpenAuth("signup")}
              className="vision-glass-btn-dark"
            >
              Sign Up
            </button>
          </div>
        </div>
      </header>

      <section id="overview" className="vision-hero">
        <div ref={heroMediaRef} className="vision-hero-media">
          <img
            src={hospitalImg}
            alt="San Mateo St. Raphael Hospital"
            className="vision-hero-img"
          />
        </div>

        <div ref={heroTextRef} className="vision-hero-overlay-text">
          <h1 className="vision-hero-title">San Mateo St. Raphael</h1>
          <p className="vision-hero-subtitle">
            Connected patient recovery, daily vitals monitoring, and coordinated clinical care.
          </p>
        </div>
      </section>

      <section id="doctors" className="vision-section">
        <div>
          <p className="vision-eyebrow">Clinical Team</p>
          <h2 className="vision-section-heading">Doctors</h2>
        </div>

        <div className="vision-grid">
          {DOCTORS_LIST.map((doc) => {
            const isFlipped = Boolean(flippedIds[doc.id]);
            return (
              <button
                key={doc.id}
                type="button"
                onClick={() => toggleDoctorFlip(doc.id)}
                aria-pressed={isFlipped}
                className={`vision-glass-card vision-doctor-card ${
                  isFlipped ? "is-flipped" : ""
                }`}
              >
                <div
                  key={isFlipped ? `${doc.id}-back` : `${doc.id}-front`}
                  className={`vision-doctor-face ${
                    isFlipped ? "vision-doctor-back is-entering" : "is-entering"
                  }`}
                >
                  {!isFlipped ? (
                    <>
                      <img
                        src={doc.image}
                        alt={doc.name}
                        className="vision-doctor-img"
                        onError={(e) => {
                          e.currentTarget.style.display = "none";
                        }}
                      />
                      <p className="vision-card-title">{doc.name}</p>
                      <p className="vision-card-desc">{doc.specialty}</p>
                    </>
                  ) : (
                    <>
                      <p className="vision-card-title">{doc.fullName}</p>
                      <p className="vision-card-desc">
                        <strong>Experience:</strong> {doc.experience}
                      </p>
                      <p className="vision-card-desc">
                        <strong>Education:</strong> {doc.education}
                      </p>
                      <span className="vision-flip-hint">Click to view photo</span>
                    </>
                  )}
                </div>
              </button>
            );
          })}
        </div>
      </section>

      <section id="departments" className="vision-section vision-dept-section">
        <div>
          <p className="vision-eyebrow">Departments</p>
          <h2 className="vision-section-heading">Specialized Medical Departments</h2>
        </div>

        <div className="vision-dept-grid">
          {departments.map((dept, index) => {
            const isSelected = selectedDept === dept.name;
            const countText =
              dept.doctors.length === 1
                ? "1 Doctor Available"
                : `${dept.doctors.length} Doctors Available`;

            return (
              <button
                key={dept.name}
                type="button"
                onClick={() => setSelectedDept(dept.name)}
                className={`vision-dept-card ${isSelected ? "is-selected" : ""}`}
              >
                <DepartmentLogo index={index} />
                <p className="vision-card-title">{dept.name}</p>
                <p className="vision-card-desc">{dept.doctors.join(", ")}</p>
                <span className="vision-dept-count">{countText}</span>
              </button>
            );
          })}
        </div>
      </section>

      <section id="services" className="vision-section vision-section-last">
        <div>
          <p className="vision-eyebrow">Care Units</p>
          <h2 className="vision-section-heading">Services</h2>
        </div>

        <div className="vision-grid">
          {SERVICES_LIST.map((service) => (
            <div
              key={service.id}
              className="vision-glass-card vision-service-card"
            >
              <img
                src={service.image}
                alt={service.name}
                className="vision-service-img"
                onError={(e) => {
                  e.currentTarget.style.display = "none";
                }}
              />
              <p className="vision-card-title">{service.name}</p>
              <p className="vision-card-desc">{service.description}</p>
            </div>
          ))}
        </div>
      </section>

      <footer className="vision-footer">
        <div className="vision-footer-grid">
          <div className="vision-footer-col">
            <h3 className="vision-footer-heading">San Mateo St. Raphael</h3>
            <p className="vision-footer-text">
              Connected patient recovery, daily vitals monitoring, and coordinated clinical care.
            </p>
          </div>

          <div className="vision-footer-col">
            <h4 className="vision-footer-subheading">Menu</h4>
            <a
              href="#overview"
              onClick={(e) => handleNavAnchor(e, "overview")}
              className="vision-footer-link"
            >
              Overview
            </a>
            <a
              href="#doctors"
              onClick={(e) => handleNavAnchor(e, "doctors")}
              className="vision-footer-link"
            >
              Doctors
            </a>
            <a
              href="#departments"
              onClick={(e) => handleNavAnchor(e, "departments")}
              className="vision-footer-link"
            >
              Departments
            </a>
            <a
              href="#services"
              onClick={(e) => handleNavAnchor(e, "services")}
              className="vision-footer-link"
            >
              Services
            </a>
          </div>

          <div className="vision-footer-col">
            <h4 className="vision-footer-subheading">Address</h4>
            <p className="vision-footer-text">San Mateo</p>
          </div>
        </div>

        <div className="vision-footer-bottom">
          <span>San Mateo St. Raphael</span>
        </div>
      </footer>
    </div>
  );
}