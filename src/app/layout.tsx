import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "โรงแรมโนราวิลล์ | วิทยาลัยเทคนิคพัทลุง - ระบบบริหารจัดการโรงแรม",
  description:
    "ระบบบริหารจัดการโรงแรมและจองห้องพักออนไลน์ โรงแรมโนราวิลล์ วิทยาลัยเทคนิคพัทลุง พร้อมระบบสิทธิ์บทบาทครบวงจร",
  icons: {
    icon: "/nora-vill-logo.png",
    shortcut: "/nora-vill-logo.png",
    apple: "/nora-vill-logo.png",
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="th" className="h-full antialiased">
      <body className="min-h-full flex flex-col bg-[#FAFAFA] text-stone-900 font-sans">
        {children}
      </body>
    </html>
  );
}
