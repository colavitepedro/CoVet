import type { Metadata, Viewport } from "next";
import { Manrope, Sora } from "next/font/google";
import { DEFAULT_THEME_ID, getThemeStyleVars } from "@/lib/theme";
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
  themeColor: "#0F2948"
};

export default function RootLayout({
  children
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="pt-BR"
      data-theme={DEFAULT_THEME_ID}
      style={getThemeStyleVars(DEFAULT_THEME_ID) as React.CSSProperties}
    >
      <body className={`${manrope.variable} ${sora.variable}`}>
        {children}
      </body>
    </html>
  );
}
