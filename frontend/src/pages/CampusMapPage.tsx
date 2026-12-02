import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { MapPin, Phone, UserCheck, UserX } from "lucide-react";
import { api } from "../api/client";
import type { User } from "../types";

const PIN_COORDS: Record<string, { x: number; y: number }> = {
  "hod.cse@psgitech.ac.in": { x: 165, y: 85 },
  "arun.prakash@psgitech.ac.in": { x: 255, y: 120 },
  "meenakshi.r@psgitech.ac.in": { x: 265, y: 195 },
  "karthik.vel@psgitech.ac.in": { x: 420, y: 145 },
  "office.cse@psgitech.ac.in": { x: 120, y: 215 },
};

export function CampusMapPage() {
  const { data: users = [] } = useQuery({
    queryKey: ["users", "all"],
    queryFn: () => api.listUsers(),
  });

  const faculty = users.filter((u) => u.role === "hod" || u.role === "tutor" || u.role === "admin");
  const [selected, setSelected] = useState<User | null>(null);
  const active = selected || faculty[0] || null;

  return (
    <div className="space-y-5">
      <div>
        <p className="text-xs font-bold uppercase tracking-wider text-[var(--text-muted)]">
          PSG iTech Campus · Find My Approver
        </p>
        <h1 className="font-serif-heading text-2xl font-bold">Faculty Rooms & Availability</h1>
      </div>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
        <div className="surface-card p-4 lg:col-span-2">
          <svg
            viewBox="0 0 560 300"
            className="w-full rounded-2xl bg-[var(--bg-oat)]/60"
            role="img"
            aria-label="PSG iTech Campus Map"
          >
            <path d="M80 155 H480" stroke="var(--border-strong)" strokeWidth="14" strokeLinecap="round" />
            <path d="M210 50 V260" stroke="var(--border-strong)" strokeWidth="10" strokeLinecap="round" />

            <rect x="65" y="45" width="240" height="190" rx="18" fill="var(--bg-card)" />
            <text x="82" y="70" fontSize="12" fontWeight="700" fill="var(--text-muted)">
              BLOCK A · CSE & HOD
            </text>

            <rect x="355" y="65" width="150" height="150" rx="18" fill="var(--bg-card)" />
            <text x="372" y="90" fontSize="12" fontWeight="700" fill="var(--text-muted)">
              BLOCK B · LABS
            </text>

            <rect x="20" y="250" width="110" height="32" rx="10" fill="#788C5D" />
            <text x="75" y="270" textAnchor="middle" fontSize="11" fontWeight="700" fill="#FFFFFF">
              Main Gate QR
            </text>

            {faculty.map((f) => {
              const pos = PIN_COORDS[f.email] || { x: 200, y: 150 };
              const isSel = active?.id === f.id;
              return (
                <g
                  key={f.id}
                  transform={`translate(${pos.x}, ${pos.y})`}
                  onClick={() => setSelected(f)}
                  className="cursor-pointer"
                >
                  <circle
                    r={isSel ? 16 : 12}
                    fill={f.is_available ? "#788C5D" : "#B5523A"}
                    stroke="#FFFFFF"
                    strokeWidth="3"
                  />
                  <text
                    y="26"
                    textAnchor="middle"
                    fontSize="10"
                    fontWeight="700"
                    fill="var(--text-charcoal)"
                  >
                    {f.name.replace("Dr. ", "").replace("Prof. ", "").split(" ")[0]}
                  </text>
                </g>
              );
            })}
          </svg>
        </div>

        <div className="space-y-3">
          {active && (
            <div className="surface-card p-5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold uppercase tracking-wider text-[var(--accent-terracotta)]">
                  {active.role}
                </span>
                <span
                  className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                    active.is_available
                      ? "bg-[#E4ECE0] text-[#4C5F35]"
                      : "bg-[#F6DFDA] text-[#9A3A24]"
                  }`}
                >
                  {active.is_available ? <UserCheck className="h-3 w-3" /> : <UserX className="h-3 w-3" />}
                  {active.is_available ? "Available" : "Away"}
                </span>
              </div>
              <h2 className="mt-1 font-serif-heading text-xl font-bold">{active.name}</h2>
              <p className="mt-1 flex items-center gap-1.5 text-xs text-[var(--text-muted)]">
                <MapPin className="h-3.5 w-3.5 text-[var(--accent-olive)]" />
                {active.office_room || "CSE Block"}
              </p>

              {active.phone && (
                <a
                  href={`tel:${active.phone}`}
                  className="mt-4 inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[var(--accent-terracotta)] py-2.5 text-xs font-semibold text-white"
                >
                  <Phone className="h-3.5 w-3.5" />
                  Call {active.phone}
                </a>
              )}
            </div>
          )}

          <div className="surface-oat space-y-1.5 p-3">
            {faculty.map((f) => (
              <button
                key={f.id}
                type="button"
                onClick={() => setSelected(f)}
                className={`flex w-full items-center justify-between rounded-xl px-3 py-2 text-left text-xs ${
                  active?.id === f.id ? "bg-[var(--bg-card)] font-semibold shadow-xs" : ""
                }`}
              >
                <span>{f.name}</span>
                <span
                  className={`h-2 w-2 rounded-full ${
                    f.is_available ? "bg-[var(--accent-olive)]" : "bg-[var(--accent-clay)]"
                  }`}
                />
              </button>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
