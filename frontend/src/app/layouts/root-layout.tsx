import type { ReactNode } from "react";
import { AppFooter } from "@/widgets/app-footer";
import { AppHeader } from "@/widgets/app-header";

export function RootLayout({ children }: Readonly<{ children: ReactNode }>) {
  return (
    <html lang="ru">
      <body>
        <AppHeader />
        {children}
        <AppFooter />
      </body>
    </html>
  );
}
