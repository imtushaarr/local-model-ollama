import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import { ErrorListener } from "@/components/error-listener";
import { themeScript } from "@/lib/theme";
import "./globals.css";

const geistSans = Geist({ variable: "--font-geist-sans", subsets: ["latin"] });
const geistMono = Geist_Mono({ variable: "--font-geist-mono", subsets: ["latin"] });

export const metadata: Metadata = {
  title: { default: "Exorai", template: "%s · Exorai" },
  description: "AI usage and cost tracking",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      className={`${geistSans.variable} ${geistMono.variable} antialiased`}
      suppressHydrationWarning
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
      </head>
      <body className="flex min-h-screen flex-col md:flex-row">
        {children}
        <ErrorListener />
      </body>
    </html>
  );
}
