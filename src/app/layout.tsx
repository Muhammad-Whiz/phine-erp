import type { Metadata, Viewport } from "next";
import { Outfit, Plus_Jakarta_Sans, Quicksand, JetBrains_Mono, Playfair_Display, Anton } from "next/font/google";
import "./globals.css";
import { Toaster } from "@/components/ui/toaster";

// Display — geometric, premium headlines & wordmarks
const outfit = Outfit({
  variable: "--font-outfit",
  subsets: ["latin"],
  display: "swap",
});

// Body — premium, readable, softly rounded: sugar for the eye
const jakarta = Plus_Jakarta_Sans({
  variable: "--font-jakarta",
  subsets: ["latin"],
  display: "swap",
});

// Candy — rounded, sweet accents (welcome screens, badges)
const quicksand = Quicksand({
  variable: "--font-quicksand",
  subsets: ["latin"],
  display: "swap",
});

// Lux — high-fashion serif italics (the maison accent)
const playfair = Playfair_Display({
  variable: "--font-playfair",
  subsets: ["latin"],
  style: ["normal", "italic"],
  display: "swap",
});

// Anton — condensed poster type (manifesto headlines)
const anton = Anton({
  variable: "--font-anton",
  subsets: ["latin"],
  weight: "400",
  display: "swap",
});

// Mono — terminal HUD numerals
const jetbrains = JetBrains_Mono({
  variable: "--font-jetbrains",
  subsets: ["latin"],
  display: "swap",
});

export const metadata: Metadata = {
  title: {
    default: "PHINE-ERP — Financial Command System",
    template: "%s · PHINE-ERP",
  },
  description:
    "PHINE-ERP — the financial command system of Pine Hills Institute of Nursing & Allied Health Sciences, Abbottabad. Income tokens, out-going heads, MD supreme command.",
  applicationName: "PHINE-ERP",
  icons: {
    icon: "/brand/logo.png",
    apple: "/brand/logo.png",
  },
  openGraph: {
    title: "PHINE-ERP — Financial Command System",
    description:
      "Fee tokens with automatic stamping, six out-going heads, MD above all. Pine Hills INAHS Abbottabad.",
    siteName: "PHINE-ERP",
    type: "website",
  },
};

export const viewport: Viewport = {
  themeColor: "#fff8f5",
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className="dark" suppressHydrationWarning>
      <body
        className={`${outfit.variable} ${jakarta.variable} ${quicksand.variable} ${playfair.variable} ${anton.variable} ${jetbrains.variable} antialiased bg-background text-foreground min-h-screen`}
      >
        {children}
        <Toaster />
      </body>
    </html>
  );
}
