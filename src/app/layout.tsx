import localFont from "next/font/local";
import type { ReactNode } from "react";
import "./globals.css";

// Self-hosted Inter (SIL OFL, see fonts/Inter-OFL-LICENSE.txt); the CSP allows fonts from 'self' only.
const inter = localFont({
  src: "./fonts/inter-latin-wght.woff2",
  variable: "--font-inter",
  display: "swap",
  weight: "100 900",
});

export const metadata = { title: "CallBackSurvey" };

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" className={inter.variable}>
      <body>{children}</body>
    </html>
  );
}
