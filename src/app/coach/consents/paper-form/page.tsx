"use client";
// src/app/coach/consents/paper-form/page.tsx
// Print-only page — opens in a new tab; coach prints it and hands it to the parent.
// No auth required for printing.
//
// v2 form: splits the old "photos & videos on GRS social media" box into two
// separate boxes — GRS platform (box 3) and GRS Facebook Page (box 4).
// Existing approved v1 forms must NOT count as Facebook consent (box 4 was absent).

import { useSearchParams } from "next/navigation";
import { Suspense } from "react";

function PaperFormContent() {
  const params     = useSearchParams();
  const playerName = params?.get("name") ?? "____________________________";

  return (
    <div style={{ fontFamily: "Arial, sans-serif", maxWidth: 680, margin: "0 auto", padding: "32px 24px", color: "#000", fontSize: 13, lineHeight: 1.6 }}>

      {/* Logo / header */}
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", borderBottom: "2px solid #1a5c2a", paddingBottom: 12, marginBottom: 24 }}>
        <div>
          <div style={{ fontWeight: 800, fontSize: 20, color: "#1a5c2a" }}>Grassroots Sports</div>
          <div style={{ fontSize: 11, color: "#555" }}>Guardian / Parent Consent Form — v2</div>
        </div>
        <div style={{ fontSize: 10, color: "#777", textAlign: "right" }}>
          grassrootssports.live<br />
          Printed: {new Date().toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" })}
        </div>
      </div>

      <h2 style={{ fontSize: 15, fontWeight: 700, marginBottom: 16 }}>Parental / Guardian Consent for Minor Athlete</h2>

      {/* Player details */}
      <table style={{ width: "100%", borderCollapse: "collapse", marginBottom: 20 }}>
        <tbody>
          <tr>
            <td style={{ padding: "6px 8px", fontWeight: 600, width: "35%", background: "#f5f5f5", border: "1px solid #ccc" }}>Player&apos;s full name</td>
            <td style={{ padding: "6px 8px", border: "1px solid #ccc" }}>{playerName}</td>
          </tr>
          <tr>
            <td style={{ padding: "6px 8px", fontWeight: 600, background: "#f5f5f5", border: "1px solid #ccc" }}>Coach / organisation</td>
            <td style={{ padding: "6px 8px", border: "1px solid #ccc" }}>____________________________</td>
          </tr>
          <tr>
            <td style={{ padding: "6px 8px", fontWeight: 600, background: "#f5f5f5", border: "1px solid #ccc" }}>Sport</td>
            <td style={{ padding: "6px 8px", border: "1px solid #ccc" }}>____________________________</td>
          </tr>
        </tbody>
      </table>

      {/* Explanation */}
      <div style={{ background: "#f9f9f9", border: "1px solid #ddd", borderRadius: 6, padding: "12px 14px", marginBottom: 20, fontSize: 12 }}>
        <strong>What is Grassroots Sports?</strong><br />
        Grassroots Sports (grassrootssports.live) is a talent discovery and sports sponsorship platform for young athletes in Zimbabwe. Coaches register players to give them a digital profile, connect with scouts, and access sponsorship opportunities.
      </div>

      {/* Consent choices */}
      <h3 style={{ fontSize: 13, fontWeight: 700, marginBottom: 10 }}>Please tick the boxes you agree to:</h3>

      <div style={{ border: "1px solid #ccc", borderRadius: 6, overflow: "hidden", marginBottom: 20 }}>
        {[
          {
            label: "1.  GRS Profile",
            desc:  "I consent for my child to have a player profile on Grassroots Sports. Their profile will be visible to registered scouts and coaches.",
          },
          {
            label: "2.  Sponsorship case",
            desc:  "I consent for my child's coach to create a sponsorship case on their behalf on Grassroots Sports. This may allow sponsors to contribute to their sporting costs (kit, travel, training fees, etc.). No financial data will be shared with the athlete directly.",
          },
          {
            label: "3.  Photos and videos on the GRS website and app",
            desc:  "I consent for Grassroots Sports to show my child's photos and videos on the GRS website and app. This content is visible only to logged-in scouts and coaches.",
          },
          {
            label: "4.  Photos and videos on the public GRS Facebook Page",
            desc:  "I consent for Grassroots Sports to share my child's photos and videos on the public GRS Facebook Page. I understand this content will be visible to anyone. I understand I can withdraw this consent at any time.",
          },
        ].map(({ label, desc }) => (
          <div key={label} style={{ display: "flex", alignItems: "flex-start", gap: 12, padding: "12px 14px", borderBottom: "1px solid #e5e5e5" }}>
            <div style={{ width: 20, height: 20, border: "2px solid #333", borderRadius: 3, flexShrink: 0, marginTop: 2 }} />
            <div>
              <strong style={{ fontSize: 13 }}>{label}</strong>
              <p style={{ margin: "4px 0 0", fontSize: 12, color: "#444" }}>{desc}</p>
            </div>
          </div>
        ))}
      </div>

      {/* Withdrawal notice */}
      <div style={{ background: "#fffbf0", border: "1px solid #e5c84a", borderRadius: 6, padding: "10px 14px", marginBottom: 24, fontSize: 12 }}>
        <strong>Right to withdraw:</strong> You can withdraw any of the above consents at any time by contacting the coach or visiting the withdrawal link that will be provided to you after this form is submitted digitally.
      </div>

      {/* Signature block */}
      <h3 style={{ fontSize: 13, fontWeight: 700, marginBottom: 12 }}>Parent / Guardian declaration</h3>

      <table style={{ width: "100%", borderCollapse: "collapse", marginBottom: 32 }}>
        <tbody>
          <tr>
            <td style={{ padding: "8px 8px", fontWeight: 600, width: "35%", background: "#f5f5f5", border: "1px solid #ccc" }}>Full name</td>
            <td style={{ padding: "8px 8px", border: "1px solid #ccc" }}>____________________________</td>
          </tr>
          <tr>
            <td style={{ padding: "8px 8px", fontWeight: 600, background: "#f5f5f5", border: "1px solid #ccc" }}>Relationship to child</td>
            <td style={{ padding: "8px 8px", border: "1px solid #ccc" }}>
              ☐ Parent &nbsp;&nbsp; ☐ Legal guardian &nbsp;&nbsp; ☐ Grandparent &nbsp;&nbsp; ☐ Other: ___________
            </td>
          </tr>
          <tr>
            <td style={{ padding: "8px 8px", fontWeight: 600, background: "#f5f5f5", border: "1px solid #ccc" }}>Signature</td>
            <td style={{ padding: "32px 8px 8px", border: "1px solid #ccc" }}></td>
          </tr>
          <tr>
            <td style={{ padding: "8px 8px", fontWeight: 600, background: "#f5f5f5", border: "1px solid #ccc" }}>Date</td>
            <td style={{ padding: "8px 8px", border: "1px solid #ccc" }}>____________________________</td>
          </tr>
        </tbody>
      </table>

      {/* Coach use only */}
      <div style={{ borderTop: "1px dashed #aaa", paddingTop: 16, fontSize: 11, color: "#777" }}>
        <strong>For coach use only:</strong> Once signed, photograph this form clearly and upload it via the Consents tab in your Coach Hub on grassrootssports.live. Keep the original paper form on file for 2 years.
      </div>

      {/* Print button — hidden in print */}
      <div className="no-print" style={{ marginTop: 32, textAlign: "center" }}>
        <button
          onClick={() => window.print()}
          style={{ padding: "12px 32px", borderRadius: 10, border: "none", background: "#1a5c2a", color: "#fff", fontWeight: 700, fontSize: 14, cursor: "pointer" }}
        >
          Print this form
        </button>
      </div>

      <style>{`@media print { .no-print { display: none !important; } }`}</style>
    </div>
  );
}

export default function PaperFormPage() {
  return (
    <Suspense fallback={<div style={{ padding: 32, textAlign: "center", color: "#6b7280", fontSize: 13 }}>Loading…</div>}>
      <PaperFormContent />
    </Suspense>
  );
}
