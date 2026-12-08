import type { Metadata } from "next";
import { Inter } from "next/font/google";
import "./globals.css";
import { ThemeProvider, ToastProvider } from "@/components/providers";

const inter = Inter({ subsets: ["latin", "vietnamese"] });

export const metadata: Metadata = {
  title: "NEXUS SCADA — Nền tảng Giám sát Môi trường & Điều khiển IIoT Thông minh",
  description:
    "Hệ thống SCADA/HMI thời gian thực, Digital Twin P&ID, Bảo trì dự đoán OEE, Tự động hóa khóa liên động và Kết nối ESP32/MQTT.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="vi" suppressHydrationWarning>
      <body className={inter.className}>
        <ThemeProvider>
          <ToastProvider>{children}</ToastProvider>
        </ThemeProvider>
      </body>
    </html>
  );
}
