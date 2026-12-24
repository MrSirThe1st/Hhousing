import type { Metadata } from "next";
import { headers } from "next/headers";
import "./globals.css";
import "./form-controls.css";
import "./actions.css";
import "./loading-layout.css";
import "./presentation.css";
import { AuthProvider } from "../contexts/auth-context";
import { BookDemoProvider } from "../contexts/book-demo-context";
import { BrandProvider } from "../contexts/brand-context";
import { ThemeProvider } from "../contexts/theme-context";
import TawkToWidget from "../components/tawk-to-widget";
import { getRequestBrandPresentation } from "../lib/brand/get-request-brand-presentation";

// Host → brand chrome (Tawk, logos, signup gating) must resolve per request.
// Without this, prerender/CDN can bake Haraka interim tokens onto Orbit hosts.
export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Haraka Property — Gestionnaire",
  description: "Tableau de bord gestionnaire Haraka Property",
};

const THEME_INIT_SCRIPT = `(function () {
  try {
    var path = window.location.pathname || "/";
    // Public landing and maintenance stay light — never flash dark from stored preference.
    if (path === "/" || path === "/maintenance") {
      document.documentElement.classList.remove("dark");
      return;
    }
    var stored = localStorage.getItem("hhousing.theme");
    var theme = stored === "dark" || stored === "light"
      ? stored
      : (window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light");
    if (theme === "dark") {
      document.documentElement.classList.add("dark");
    } else {
      document.documentElement.classList.remove("dark");
    }
  } catch (e) {}
})();`;

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>): Promise<React.ReactElement> {
  const brand = await getRequestBrandPresentation();
  const headerStore = await headers();
  const suppressSupportWidget = headerStore.get("x-hh-maintenance-page") === "1";

  return (
    <html lang="fr" suppressHydrationWarning>
      <head>
        {/* eslint-disable-next-line react/no-danger */}
        <script dangerouslySetInnerHTML={{ __html: THEME_INIT_SCRIPT }} />
        {brand.faviconUrl ? (
          <link rel="icon" href={brand.faviconUrl} />
        ) : null}
      </head>
      <body style={{ ["--brand-primary" as string]: brand.isHarakaDirect ? "var(--color-primary)" : brand.primaryColor }} className="bg-gray-50 text-foreground antialiased dark:bg-[#0a1120] dark:text-slate-100" suppressHydrationWarning>
        <BrandProvider brand={brand}>
          <ThemeProvider>
            <AuthProvider>
              <BookDemoProvider>{children}</BookDemoProvider>
            </AuthProvider>
          </ThemeProvider>
          {suppressSupportWidget ? null : <TawkToWidget />}
        </BrandProvider>
      </body>
    </html>
  );
}
