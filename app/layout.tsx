import type { Metadata, Viewport } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "物々交換",
  description: "誰とでもいつでも物々交換できるサイト",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  maximumScale: 1,
};

const themeScript = `(function(){try{var h=localStorage.getItem("kaecco-theme");if(!h||!/^#[0-9a-fA-F]{6}$/.test(h))return;var r=parseInt(h.slice(1,3),16),g=parseInt(h.slice(3,5),16),b=parseInt(h.slice(5,7),16);var m=function(c){return Math.round(c*0.06+255*0.94)};var s=document.documentElement.style;s.setProperty("--color-gold",r+" "+g+" "+b);s.setProperty("--color-gold-soft",m(r)+" "+m(g)+" "+m(b));}catch(e){}})();`;

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="ja" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
      </head>
      <body>{children}</body>
    </html>
  );
}
