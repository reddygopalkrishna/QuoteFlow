import type { Metadata } from "next";
import "./globals.css";
import ClientInit from "@/components/ClientInit";

export const metadata: Metadata = {
  title: "QuoteFlow — Sales operations, in flow",
  description: "An AI sales teammate for B2B distributor order enquiries.",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <body>
        <ClientInit />
        {children}
      </body>
    </html>
  );
}
