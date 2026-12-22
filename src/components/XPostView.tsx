"use client";

import React from "react";
import { ArrowUpRight } from "lucide-react";
import type { XMediaItem, XPostData } from "@/types/reader";

interface XPostViewProps {
  xpost: XPostData;
  onZoomImage: (url: string, alt?: string) => void;
}

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "X";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

function MediaGrid({
  media,
  onZoomImage,
}: {
  media: XMediaItem[];
  onZoomImage: (url: string, alt?: string) => void;
}) {
  if (!media.length) return null;
  const countClass = `count-${Math.min(media.length, 4)}`;

  return (
    <div className={`x-media-grid ${countClass}`}>
      {media.map((m, idx) =>
        m.type === "video" || m.type === "gif" ? (
          <div key={idx} className="x-media-item">
            <video
              src={m.url}
              poster={m.thumbnailUrl}
              controls={m.type === "video"}
              autoPlay={m.type === "gif"}
              loop={m.type === "gif"}
              muted={m.type === "gif"}
              playsInline
            />
          </div>
        ) : (
          <button
            key={idx}
            type="button"
            className="x-media-item"
            onClick={() => onZoomImage(m.url, m.alt)}
            aria-label={m.alt || "Zoom image"}
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={m.url} alt={m.alt || "Post image"} loading="lazy" />
          </button>
        )
      )}
    </div>
  );
}

export function XPostView({ xpost, onZoomImage }: XPostViewProps) {
  return (
    <div className="x-editorial-wrap">
      <div className="x-editorial-kicker">
        <span>X · Pure Editorial View</span>
        <a
          href={xpost.url}
          target="_blank"
          rel="noopener noreferrer"
          style={{
            display: "inline-flex",
            alignItems: "center",
            gap: 4,
            textDecoration: "none",
            textTransform: "none",
            letterSpacing: 0,
            fontSize: 12.5,
          }}
        >
          Original on X <ArrowUpRight size={13} />
        </a>
      </div>

      <article className="x-editorial-card">
        {/* Author */}
        <header className="x-author-row x-focus-block is-focused">
          {xpost.authorAvatar ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={xpost.authorAvatar}
              alt={xpost.authorName}
              className="x-avatar"
            />
          ) : (
            <div className="x-avatar-fallback" aria-hidden="true">
              {getInitials(xpost.authorName)}
            </div>
          )}
          <div>
            <div className="x-author-name">{xpost.authorName}</div>
            <div className="x-author-meta">
              {xpost.authorHandle}
              {xpost.createdAt ? ` · ${xpost.createdAt}` : ""}
            </div>
          </div>
        </header>

        {/* Optional X Article Title */}
        {xpost.articleTitle && (
          <h1
            className="article-title x-focus-block"
            style={{ marginBottom: 20, fontSize: "clamp(24px, 3.5vw, 32px)" }}
          >
            {xpost.articleTitle}
          </h1>
        )}

        {/* Main Post Copy */}
        {xpost.paragraphs.length > 0 && (
          <div className="x-body">
            {xpost.paragraphs.map((para, idx) => (
              <p key={idx} className="x-focus-block">
                {para}
              </p>
            ))}
          </div>
        )}

        {/* Optional X Article Body */}
        {xpost.articleHtml && (
          <div
            className="velum-prose"
            style={{ marginTop: 22 }}
            dangerouslySetInnerHTML={{ __html: xpost.articleHtml }}
          />
        )}

        {/* Media Gallery */}
        {xpost.media.length > 0 && (
          <div className="x-focus-block">
            <MediaGrid media={xpost.media} onZoomImage={onZoomImage} />
          </div>
        )}

        {/* Cleanly Nested Quote Tweet */}
        {xpost.quote && (
          <section className="x-quote-card x-focus-block" aria-label="Quoted post">
            <div className="x-quote-header">
              <span className="x-quote-author">{xpost.quote.authorName}</span>
              <span className="x-quote-handle">
                {xpost.quote.authorHandle}
                {xpost.quote.createdAt ? ` · ${xpost.quote.createdAt}` : ""}
              </span>
              <a
                href={xpost.quote.url}
                target="_blank"
                rel="noopener noreferrer"
                style={{
                  marginLeft: "auto",
                  fontSize: 11.5,
                  textDecoration: "none",
                  display: "inline-flex",
                  alignItems: "center",
                  gap: 3,
                }}
              >
                Quoted <ArrowUpRight size={11} />
              </a>
            </div>
            <div className="x-quote-body">
              {xpost.quote.paragraphs.map((p, idx) => (
                <p key={idx}>{p}</p>
              ))}
            </div>
            {xpost.quote.media.length > 0 && (
              <MediaGrid media={xpost.quote.media} onZoomImage={onZoomImage} />
            )}
          </section>
        )}

        {/* Calm Footer — zero engagement clutter */}
        <footer className="x-editorial-footer">
          <span>Engagement counts hidden for calm reading</span>
          <a
            href={xpost.url}
            target="_blank"
            rel="noopener noreferrer"
            style={{
              textDecoration: "none",
              display: "inline-flex",
              alignItems: "center",
              gap: 4,
            }}
          >
            View on X <ArrowUpRight size={12} />
          </a>
        </footer>
      </article>
    </div>
  );
}
