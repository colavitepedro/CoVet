import type { Metadata, Viewport } from "next";
import { cookies } from "next/headers";
import { Manrope, Sora } from "next/font/google";
import { DEFAULT_THEME_ID, getThemeStyleVars, resolveThemeId, THEME_STORAGE_KEY } from "@/lib/theme";
import "./globals.css";
import "@/components/ui/ui.css";

const manrope = Manrope({
  subsets: ["latin"],
  variable: "--font-body",
  display: "swap"
});

const sora = Sora({
  subsets: ["latin"],
  variable: "--font-heading",
  display: "swap"
});

export const metadata: Metadata = {
  title: "CoVet",
  applicationName: "CoVet",
  description: "Gestão operacional para clínicas veterinárias",
  icons: {
    icon: "/brand/covet-icon.svg",
    shortcut: "/brand/covet-icon.svg",
    apple: "/brand/covet-icon.svg"
  }
};

export const viewport: Viewport = {
  themeColor: "#11263F"
};

export default function RootLayout({
  children
}: Readonly<{
  children: React.ReactNode;
}>) {
  const initialThemeId = resolveThemeId(
    cookies().get(THEME_STORAGE_KEY)?.value ?? DEFAULT_THEME_ID
  );

  return (
    <html
      lang="pt-BR"
      suppressHydrationWarning
      data-theme={initialThemeId}
      style={getThemeStyleVars(initialThemeId) as React.CSSProperties}
    >
      <body className={`${manrope.variable} ${sora.variable}`}>
        {children}
      </body>
    </html>
  );
}
