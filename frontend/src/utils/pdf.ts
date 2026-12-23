import { jsPDF } from "jspdf";
import QRCode from "qrcode";
import type { LeaveRequest } from "../types";
import { formatDateRange, formatDateTime } from "./format";

async function rasterizeSignature(dataUrl: string): Promise<string> {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      const canvas = document.createElement("canvas");
      canvas.width = 240;
      canvas.height = 72;
      const ctx = canvas.getContext("2d");
      if (ctx) {
        ctx.fillStyle = "#FFFFFF";
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      }
      resolve(canvas.toDataURL("image/png"));
    };
    img.onerror = () => resolve(dataUrl);
    img.src = dataUrl;
  });
}

export async function downloadSignedPassPdf(req: LeaveRequest): Promise<void> {
  const doc = new jsPDF({ unit: "pt", format: "a4" });
  const pageW = doc.internal.pageSize.getWidth();

  // Warm header band
  doc.setFillColor(239, 233, 221);
  doc.rect(0, 0, pageW, 100, "F");

  doc.setFont("times", "bold");
  doc.setFontSize(22);
  doc.setTextColor(43, 41, 38);
  doc.text("PSG Institute of Technology and Applied Research", 44, 46);

  doc.setFont("helvetica", "normal");
  doc.setFontSize(11);
  doc.setTextColor(107, 101, 94);
  doc.text("LeaveEase Official Digital Leave / Permission Pass", 44, 68);

  // Status badge
  doc.setFillColor(120, 140, 93);
  doc.roundedRect(pageW - 140, 34, 96, 26, 12, 12, "F");
  doc.setTextColor(255, 255, 255);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(10);
  doc.text(req.status.toUpperCase(), pageW - 92, 51, { align: "center" });

  // Student & Pass Details
  let y = 135;
  doc.setTextColor(43, 41, 38);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(13);
  doc.text(`Pass #${req.id} — ${req.type}`, 44, y);
  y += 24;

  const rows: [string, string][] = [
    ["Student Name", req.student_name || "Student"],
    ["Student ID", `${req.student_roll_no || "-"} · ${req.student_department || "CSE"}`],
    ["Window / Dates", formatDateRange(req.from_datetime, req.to_datetime, req.type)],
    ["From", formatDateTime(req.from_datetime)],
    ["To", formatDateTime(req.to_datetime)],
    ["Reason", req.reason],
    ["QR Token", req.qr_token || "PENDING"],
  ];

  doc.setFontSize(10.5);
  for (const [label, value] of rows) {
    doc.setFont("helvetica", "bold");
    doc.setTextColor(107, 101, 94);
    doc.text(label, 44, y);
    doc.setFont("helvetica", "normal");
    doc.setTextColor(43, 41, 38);
    const wrapped = doc.splitTextToSize(value, 340);
    doc.text(wrapped, 160, y);
    y += Math.max(22, wrapped.length * 14 + 8);
  }

  // Digital Signatures
  y += 16;
  doc.setDrawColor(230, 224, 214);
  doc.line(44, y, pageW - 44, y);
  y += 26;

  doc.setFont("helvetica", "bold");
  doc.setFontSize(12);
  doc.text("Digital Approvals & Signatures", 44, y);
  y += 20;

  let sigX = 44;
  for (const app of req.approvals) {
    doc.setFont("helvetica", "bold");
    doc.setFontSize(10);
    doc.setTextColor(43, 41, 38);
    doc.text(`${app.stage.toUpperCase()}: ${app.approver_name || "Approver"}`, sigX, y);
    doc.setFont("helvetica", "normal");
    doc.setFontSize(9);
    doc.setTextColor(107, 101, 94);
    doc.text(`${app.decision} · ${formatDateTime(app.decided_at)}`, sigX, y + 14);

    if (app.signature_image) {
      try {
        const png = await rasterizeSignature(app.signature_image);
        doc.addImage(png, "PNG", sigX, y + 22, 160, 48);
      } catch {
        // skip if image cannot be embedded
      }
    }
    sigX += 240;
  }

  // QR Code at bottom right
  if (req.qr_token) {
    const qrDataUrl = await QRCode.toDataURL(req.qr_token, {
      width: 140,
      margin: 1,
      color: { dark: "#2B2926", light: "#FAF9F5" },
    });
    doc.addImage(qrDataUrl, "PNG", pageW - 170, y + 85, 120, 120);
    doc.setFontSize(8.5);
    doc.setTextColor(107, 101, 94);
    doc.text("Scan at Security Gate", pageW - 110, y + 216, { align: "center" });
  }

  doc.save(`LeaveEase-Pass-${req.id}.pdf`);
}
