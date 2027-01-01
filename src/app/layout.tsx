import type { Metadata } from "next";
import { IBM_Plex_Sans_Arabic } from "next/font/google";
import "./globals.css";
import { ThemeScript } from "@/components/ThemeToggle";

const arabic = IBM_Plex_Sans_Arabic({
  subsets: ["arabic"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-arabic",
  display: "swap",
});

export const metadata: Metadata = {
  title: "مركز الكوثر الثقافي | منصة فتاوى مراجع النجف الأشرف الموثّقة",
  description:
    "مركز الكوثر الثقافي — منصة فتاوى مراجع النجف الأشرف الموثّقة: وصول إلى النص الرسمي مع بطاقات إلكترونية وخارطة ذهنية، بلا اختلاق.",
};

export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="ar" dir="rtl" suppressHydrationWarning className={arabic.variable}>
      <head>
        <ThemeScript />
      </head>
      <body className="font-sans antialiased">{children}</body>
    </html>
  );
}
