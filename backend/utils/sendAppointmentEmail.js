import nodemailer from "nodemailer";

export async function sendAppointmentConfirmationEmail({
  toEmail,
  patientName,
  doctorName,
  department,
  appointmentDate,
  timeSlot,
  reason,
}) {
  if (!toEmail) {
    return { sent: false, reason: "Missing recipient email" };
  }

  const host = process.env.SMTP_HOST || "smtp-relay.brevo.com";
  const port = Number(process.env.SMTP_PORT || 587);
  const user = process.env.SMTP_USER;
  const pass = process.env.SMTP_PASS;
  const from =
    process.env.SMTP_FROM || '"San Mateo St. Raphael Hospital" <thaheernitturi@gmail.com>';

  if (!user || !pass) {
    return { sent: false, reason: "Missing SMTP_USER or SMTP_PASS" };
  }

  const transporter = nodemailer.createTransport({
    host,
    port,
    secure: port === 465,
    auth: { user, pass },
    tls: { rejectUnauthorized: false },
  });

  const text = [
    `Hello ${patientName},`,
    "",
    "Your appointment at San Mateo St. Raphael Hospital is confirmed.",
    `Department: ${department}`,
    `Doctor: ${doctorName}`,
    `Date: ${appointmentDate}`,
    `Time Slot: ${timeSlot}`,
    `Reason: ${reason}`,
    "",
    "Your assigned doctor can now monitor your logged vitals.",
  ].join("\n");

  const html = `
    <div style="font-family: Arial, sans-serif; line-height: 1.5; color: #111827;">
      <h2>Appointment Confirmed</h2>
      <p>Hello <strong>${patientName}</strong>,</p>
      <p>Your appointment at <strong>San Mateo St. Raphael Hospital</strong> has been confirmed.</p>
      <ul>
        <li><strong>Department:</strong> ${department}</li>
        <li><strong>Doctor:</strong> ${doctorName}</li>
        <li><strong>Date:</strong> ${appointmentDate}</li>
        <li><strong>Time Slot:</strong> ${timeSlot}</li>
        <li><strong>Reason:</strong> ${reason}</li>
      </ul>
      <p>Your assigned doctor can now monitor your logged vitals.</p>
    </div>
  `;

  try {
    await transporter.sendMail({
      from,
      to: toEmail,
      subject: `Appointment Confirmed · ${appointmentDate} at ${timeSlot}`,
      text,
      html,
    });
    return { sent: true };
  } catch (err) {
    console.error("Failed to send appointment email:", err.message);
    return { sent: false, reason: err.message };
  }
}

export default sendAppointmentConfirmationEmail;