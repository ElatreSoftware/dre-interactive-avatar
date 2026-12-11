import type { Metadata } from "next";
import { Inter } from "next/font/google";

/** The DRE type: the Talk to Dr. E page is set in Inter. Loaded for the lounge only. */
const inter = Inter({ subsets: ["latin"], display: "swap", variable: "--font-inter" });

export const metadata: Metadata = {
  title: "Talk to Dr. E",
  // Framed inside a customer's page; being indexed on its own helps nobody.
  robots: { index: false, follow: false },
};

/**
 * Unlike the bubble embed, the lounge owns its whole frame, so it paints its
 * own background — see the `[data-lounge-root]` rule in globals.css.
 */
export default function LoungeLayout({ children }: { children: React.ReactNode }) {
  return (
    <div data-lounge-root className={inter.variable}>
      {children}
    </div>
  );
}
