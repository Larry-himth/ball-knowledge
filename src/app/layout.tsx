import type { Metadata } from "next";
import "@fontsource/ibm-plex-serif/400.css";
import "@fontsource/ibm-plex-serif/500.css";
import "@fontsource/ibm-plex-serif/600.css";
import "@fontsource/ibm-plex-serif/700.css";
import "./globals.css";
import { SiteHeader } from "@/components/site-header";
import { HiddenAudio } from "@/components/hidden-audio";

export const metadata: Metadata = {
  title: "0% Ball Knowledge, 100% Rant Awards",
  description: "A private awards night for the group chat. Cast your votes and join the reveal.",
};

const themeScript = `
(() => {
  try {
    const saved = localStorage.getItem("rant-awards-theme") || "system";
    const dark = saved === "dark" || (saved === "system" && matchMedia("(prefers-color-scheme: dark)").matches);
    document.documentElement.dataset.theme = dark ? "dark" : "light";
  } catch {
    document.documentElement.dataset.theme = "light";
  }
})();`;

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en" data-theme="light" suppressHydrationWarning>
      <head><script dangerouslySetInnerHTML={{ __html: themeScript }} /></head>
      <body>
        <SiteHeader />
        <HiddenAudio />
        <main className="page-shell main-content">{children}</main>
      </body>
    </html>
  );
}
