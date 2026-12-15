import type { ReactNode } from "react";
import "./globals.css";

export const metadata = { title: "IPMS" };

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="de">
      <body>{children}</body>
    </html>
  );
}
