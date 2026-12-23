"use client";

import React, { useState } from "react";
import { X, UserPlus, Trash2, Link2, Check, Shield } from "lucide-react";
import type { AllowedUserRecord } from "@/lib/firebase";

interface AccessDrawerProps {
  ownerEmail: string;
  allowedUsers: AllowedUserRecord[];
  onInvite: (email: string, label?: string) => Promise<void>;
  onRevoke: (email: string) => Promise<void>;
  onClose: () => void;
}

const EMAIL_RE = /^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/;

export function AccessDrawer({
  ownerEmail,
  allowedUsers,
  onInvite,
  onRevoke,
  onClose,
}: AccessDrawerProps) {
  const [email, setEmail] = useState("");
  const [label, setLabel] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [revokingEmail, setRevokingEmail] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [copiedLink, setCopiedLink] = useState(false);

  const handleInviteSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const normalized = email.trim().toLowerCase();
    setError(null);

    if (!EMAIL_RE.test(normalized)) {
      setError("Please enter a valid Google email address.");
      return;
    }
    if (normalized === ownerEmail.toLowerCase()) {
      setError("You already have permanent admin access.");
      return;
    }
    if (allowedUsers.some((u) => u.email.toLowerCase() === normalized)) {
      setError("That email already has access.");
      return;
    }

    setSubmitting(true);
    try {
      await onInvite(normalized, label.trim() || undefined);
      setEmail("");
      setLabel("");
    } catch {
      setError("Could not add this email right now. Please try again.");
    } finally {
      setSubmitting(false);
    }
  };

  const handleRevokeClick = async (targetEmail: string) => {
    setRevokingEmail(targetEmail);
    setError(null);
    try {
      await onRevoke(targetEmail);
    } catch {
      setError("Could not remove access right now. Please try again.");
    } finally {
      setRevokingEmail(null);
    }
  };

  const handleCopyLink = async () => {
    try {
      await navigator.clipboard.writeText(window.location.origin);
      setCopiedLink(true);
      setTimeout(() => setCopiedLink(false), 2000);
    } catch {
      setError("Could not copy link to clipboard.");
    }
  };

  return (
    <>
      <div className="drawer-backdrop" onClick={onClose} />
      <aside
        id="access-drawer"
        className="notes-drawer"
        aria-label="Manage access"
      >
        <div className="notes-drawer-header">
          <div>
            <div style={{ fontSize: 15, fontWeight: 600, color: "var(--ink)" }}>
              Manage Access
            </div>
            <div style={{ fontSize: 12, color: "var(--muted)" }}>
              Invite or revoke people anytime
            </div>
          </div>
          <button
            type="button"
            className="icon-btn"
            onClick={onClose}
            aria-label="Close access panel"
          >
            <X size={16} />
          </button>
        </div>

        <div className="notes-drawer-body">
          {/* Quick Copy Link */}
          <div className="access-link-box">
            <div style={{ fontSize: 12.5, color: "var(--muted)", lineHeight: 1.5 }}>
              Invited people sign in with their Google account and get their own
              private reading library — they can never see your reads or notes.
            </div>
            <button
              id="btn-copy-private-link"
              type="button"
              className="ghost-btn"
              style={{ width: "100%", marginTop: 10 }}
              onClick={handleCopyLink}
            >
              {copiedLink ? (
                <>
                  <Check size={14} /> Copied private link
                </>
              ) : (
                <>
                  <Link2 size={14} /> Copy private site link
                </>
              )}
            </button>
          </div>

          {/* Invite Form */}
          <form onSubmit={handleInviteSubmit} className="access-form">
            <label
              htmlFor="input-invite-email"
              style={{
                fontSize: 11.5,
                fontWeight: 600,
                textTransform: "uppercase",
                letterSpacing: "0.08em",
                color: "var(--muted)",
              }}
            >
              Invite by Google Email
            </label>
            <input
              id="input-invite-email"
              type="email"
              placeholder="friend@gmail.com"
              value={email}
              onChange={(e) => {
                setEmail(e.target.value);
                if (error) setError(null);
              }}
              className="paste-title-input"
              disabled={submitting}
              required
            />
            <input
              id="input-invite-label"
              type="text"
              placeholder="Name or note (optional)"
              maxLength={80}
              value={label}
              onChange={(e) => setLabel(e.target.value)}
              className="paste-title-input"
              disabled={submitting}
            />
            <button
              id="btn-send-invite"
              type="submit"
              className="primary-btn"
              disabled={submitting || !email.trim()}
              style={{ width: "100%" }}
            >
              <UserPlus size={15} />
              {submitting ? "Granting access…" : "Grant Access"}
            </button>
            {error && (
              <div
                role="alert"
                style={{
                  fontSize: 12.5,
                  color: "var(--accent)",
                  paddingTop: 2,
                }}
              >
                {error}
              </div>
            )}
          </form>

          {/* People with Access */}
          <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
            <div
              style={{
                fontSize: 11.5,
                fontWeight: 600,
                textTransform: "uppercase",
                letterSpacing: "0.08em",
                color: "var(--muted)",
              }}
            >
              People with Access ({allowedUsers.length + 1})
            </div>

            {/* Owner Row */}
            <div className="access-member-row">
              <div style={{ minWidth: 0 }}>
                <div
                  style={{
                    fontSize: 13.5,
                    fontWeight: 600,
                    color: "var(--ink)",
                    display: "flex",
                    alignItems: "center",
                    gap: 6,
                  }}
                >
                  <Shield size={13} style={{ color: "var(--accent)" }} />
                  <span>You (Owner)</span>
                </div>
                <div
                  style={{
                    fontSize: 12,
                    color: "var(--muted)",
                    overflow: "hidden",
                    textOverflow: "ellipsis",
                  }}
                >
                  {ownerEmail}
                </div>
              </div>
              <span className="kind-tag">Admin</span>
            </div>

            {/* Invited Members */}
            {allowedUsers.length === 0 ? (
              <div
                style={{
                  fontSize: 13,
                  color: "var(--muted)",
                  padding: "14px 12px",
                  borderRadius: "var(--radius-md)",
                  border: "1px dashed var(--border-strong)",
                  textAlign: "center",
                }}
              >
                Only you have access right now.
              </div>
            ) : (
              allowedUsers.map((member) => (
                <div key={member.email} className="access-member-row">
                  <div style={{ minWidth: 0, flex: 1 }}>
                    <div
                      style={{
                        fontSize: 13.5,
                        fontWeight: 500,
                        color: "var(--ink)",
                        overflow: "hidden",
                        textOverflow: "ellipsis",
                      }}
                    >
                      {member.label || member.email}
                    </div>
                    <div
                      style={{
                        fontSize: 12,
                        color: "var(--muted)",
                        overflow: "hidden",
                        textOverflow: "ellipsis",
                      }}
                    >
                      {member.label ? `${member.email} · ` : ""}
                      Invited{" "}
                      {new Date(member.createdAt).toLocaleDateString("en-US", {
                        month: "short",
                        day: "numeric",
                      })}
                    </div>
                  </div>
                  <button
                    type="button"
                    className="ghost-btn"
                    style={{ padding: "5px 10px", fontSize: 12 }}
                    disabled={revokingEmail === member.email}
                    onClick={() => handleRevokeClick(member.email)}
                    aria-label={`Remove access for ${member.email}`}
                  >
                    <Trash2 size={12} />
                    {revokingEmail === member.email ? "…" : "Remove"}
                  </button>
                </div>
              ))
            )}
          </div>
        </div>
      </aside>
    </>
  );
}
