import "@fontsource-variable/anek-latin/wdth.css";
import "./globals.css";
import AuthGate from "@/components/AuthGate";
import BottomNav from "@/components/BottomNav";
import Toaster from "@/components/Toaster";

export const metadata = {
  title: "Bazaar@IITGN",
  description: "Buy and sell second-hand items within the IIT Gandhinagar community.",
};

export const viewport = { themeColor: "#0e6245" };

export default function RootLayout({ children }) {
  return (
    <html lang="en" className="h-full antialiased">
      <body className="min-h-full flex flex-col">
        <AuthGate>{children}</AuthGate>
        <BottomNav />
        <Toaster />
      </body>
    </html>
  );
}
