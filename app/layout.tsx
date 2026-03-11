import type { Metadata, Viewport } from "next";
import { Manrope, Sora } from "next/font/google";
import { ThemeBootstrap } from "@/components/theme/theme-bootstrap";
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
  themeColor: "#17365F"
};

export default function RootLayout({
  children
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="pt-BR">
      <body className={`${manrope.variable} ${sora.variable}`}>
        <ThemeBootstrap />
        {children}
      </body>
    </html>
  );
}
