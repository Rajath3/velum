import type { Metadata, Viewport } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Velum — Calm Reading Sanctuary",
  description:
    "Drop any article link, X post, or Markdown text and read in a natural, eye-comfortable sanctuary with calibrated low-glare themes.",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
};

const GOOGLE_FONTS_HREF =
  "https://fonts.googleapis.com/css2?family=Atkinson+Hyperlegible:ital,wght@0,400;0,700;1,400;1,700&family=Inter:wght@400;500;600&family=JetBrains+Mono:wght@400;500&family=Literata:ital,opsz,wght@0,7..72,400..600;1,7..72,400..600&family=Newsreader:ital,opsz,wght@0,6..72,400..600;1,6..72,400..600&display=swap";

const THEME_INIT_SCRIPT = `
(function() {
  try {
    var raw = localStorage.getItem('velum-settings-v1');
    var theme = null;
    if (raw) {
      var parsed = JSON.parse(raw);
      if (parsed && parsed.themeMode === 'manual' && parsed.theme) {
        theme = parsed.theme;
      }
    }
    if (!theme) {
      var prefersDark = window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches;
      theme = prefersDark ? 'nocturnal' : 'editorial';
    }
    document.documentElement.setAttribute('data-theme', theme);
  } catch (e) {
    document.documentElement.setAttribute('data-theme', 'editorial');
  }
})();
`;

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" data-theme="editorial" suppressHydrationWarning>
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link
          rel="preconnect"
          href="https://fonts.gstatic.com"
          crossOrigin="anonymous"
        />
        <link rel="stylesheet" href={GOOGLE_FONTS_HREF} />
        <script dangerouslySetInnerHTML={{ __html: THEME_INIT_SCRIPT }} />
      </head>
      <body>{children}</body>
    </html>
  );
}
