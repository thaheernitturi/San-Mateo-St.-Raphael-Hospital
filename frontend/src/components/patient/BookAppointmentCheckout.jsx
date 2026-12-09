import { useEffect, useState } from "react";

const API_BASE = (import.meta.env.VITE_API_BASE || "").replace(/\/+$/, "");

async function parseResponseBody(res) {
  const rawText = await res.text();
  if (!rawText) return {};
  try {
    return JSON.parse(rawText);
  } catch {
    return { message: `Unexpected response format (${res.status}).` };
  }
}

export default function BookAppointmentCheckout({ token, doctors = [] }) {
  const [doctorId, setDoctorId] = useState(doctors[0]?._id || doctors[0]?.id || "");
  const [department, setDepartment] = useState(
    doctors[0]?.specialization || doctors[0]?.specialty || "General Medicine"
  );
  const [slotDate, setSlotDate] = useState("");
  const [slotTime, setSlotTime] = useState("10:00 AM");
  const [patientName, setPatientName] = useState("");
  const [patientPhone, setPatientPhone] = useState("");
  const [patientAge, setPatientAge] = useState("");
  const [reason, setReason] = useState("");
  const [loading, setLoading] = useState(false);
  const [statusMsg, setStatusMsg] = useState("");
  const [errorMsg, setErrorMsg] = useState("");

  useEffect(() => {
    if (!doctorId && doctors.length > 0) {
      const first = doctors[0];
      setDoctorId(first._id || first.id || "");
      setDepartment(first.specialization || first.specialty || "General Medicine");
    }
  }, [doctors, doctorId]);

  function handleDoctorChange(e) {
    const nextId = e.target.value;
    setDoctorId(nextId);
    const found = doctors.find((d) => String(d._id || d.id) === String(nextId));
    if (found?.specialization || found?.specialty) {
      setDepartment(found.specialization || found.specialty);
    }
  }

  async function handleBookAndPay(e) {
    e.preventDefault();
    setErrorMsg("");
    setStatusMsg("");

    if (!doctorId || !slotDate || !slotTime || !patientName || !patientPhone || !patientAge || !reason) {
      setErrorMsg("Please fill doctor, date, time slot, patient details, and reason.");
      return;
    }

    if (!API_BASE) {
      setErrorMsg("Backend API URL (VITE_API_BASE) is not configured.");
      return;
    }

    setLoading(true);
    try {
      const headers = {
        "Content-Type": "application/json",
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      };

      const orderRes = await fetch(`${API_BASE}/api/appointments/book`, {
        method: "POST",
        headers,
        body: JSON.stringify({
          doctorId,
          department,
          slotDate,
          appointmentDate: slotDate,
          slotTime,
          timeSlot: slotTime,
          patientDetails: {
            fullName: patientName,
            phone: patientPhone,
            age: Number(patientAge),
            reason,
          },
        }),
      });

      const orderData = await parseResponseBody(orderRes);
      if (!orderRes.ok) {
        throw new Error(
          orderData.message || `Could not start appointment payment (${orderRes.status})`
        );
      }

      if (!window.Cashfree) {
        throw new Error("Cashfree SDK failed to load");
      }

      const cashfree = window.Cashfree({
        mode: orderData.cashfreeEnv === "production" ? "production" : "sandbox",
      });

      await cashfree.checkout({
        paymentSessionId: orderData.paymentSessionId,
        redirectTarget: "_modal",
      });

      const verifyRes = await fetch(`${API_BASE}/api/payments/cashfree/verify`, {
        method: "POST",
        headers,
        body: JSON.stringify({ orderId: orderData.orderId }),
      });

      const verifyData = await parseResponseBody(verifyRes);
      if (!verifyRes.ok) {
        throw new Error(verifyData.message || `Payment verification failed (${verifyRes.status})`);
      }

      if (verifyData.orderStatus === "PAID") {
        setStatusMsg(`Appointment confirmed (Order: ${orderData.orderId}).`);
      } else {
        setErrorMsg(`Payment status is ${verifyData.orderStatus || "pending"}.`);
      }
    } catch (err) {
      setErrorMsg(err.message || "Something went wrong while booking.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <form
      onSubmit={handleBookAndPay}
      className="glass-panel"
      style={{ padding: 24, marginTop: 24, display: "flex", flexDirection: "column", gap: 12 }}
    >
      <h2 style={{ margin: 0, fontSize: 18 }}>Book Appointment & Pay</h2>

      <select value={doctorId} onChange={handleDoctorChange}>
        {doctors.map((doc) => {
          const id = doc._id || doc.id;
          return (
            <option key={id} value={id}>
              {doc.name} — {doc.specialization || doc.specialty || "Specialist"}
            </option>
          );
        })}
      </select>

      <input
        type="text"
        value={department}
        onChange={(e) => setDepartment(e.target.value)}
        placeholder="Department"
        required
      />

      <input
        type="date"
        value={slotDate}
        onChange={(e) => setSlotDate(e.target.value)}
        required
      />

      <input
        type="text"
        value={slotTime}
        onChange={(e) => setSlotTime(e.target.value)}
        placeholder="e.g. 10:00 AM"
        required
      />

      <input
        type="text"
        value={patientName}
        onChange={(e) => setPatientName(e.target.value)}
        placeholder="Patient full name"
        required
      />

      <input
        type="tel"
        value={patientPhone}
        onChange={(e) => setPatientPhone(e.target.value)}
        placeholder="Phone number"
        required
      />

      <input
        type="number"
        value={patientAge}
        onChange={(e) => setPatientAge(e.target.value)}
        placeholder="Age"
        min="1"
        required
      />

      <input
        type="text"
        value={reason}
        onChange={(e) => setReason(e.target.value)}
        placeholder="Reason for visit"
        required
      />

      {errorMsg && <p style={{ margin: 0, color: "#b91c1c", fontWeight: 600 }}>{errorMsg}</p>}
      {statusMsg && <p style={{ margin: 0, color: "#047857", fontWeight: 600 }}>{statusMsg}</p>}

      <button type="submit" disabled={loading}>
        {loading ? "Processing..." : "Proceed to Cashfree Payment"}
      </button>
    </form>
  );
}
