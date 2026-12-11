import "../styles/globals.css";
import type { ReactNode } from "react";
import { AppFooter } from "@/widgets/app-footer";
import { AppHeader } from "@/widgets/app-header";

export function RootLayout({ children }: Readonly<{ children: ReactNode }>) {
  return (
    <html lang="ru">
      <body className="flex min-h-screen flex-col">
        <AppHeader />
        <div className="flex-1">{children}</div>
        <AppFooter />
      </body>
    </html>
  );
}
