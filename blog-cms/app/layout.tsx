import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import type { ReactNode } from "react";
import { isAdmin } from "@/lib/auth";
import "./globals.css";

export const metadata: Metadata = {
  title: { default: "Tutorjones Journal", template: "%s · Tutorjones Journal" },
  description: "Practical ideas for planning, practice, revision, and exam preparation.",
};

export default async function RootLayout({ children }: Readonly<{ children: ReactNode }>) {
  const admin = await isAdmin();

  return (
    <html lang="en" data-scroll-behavior="smooth">
      <body>
        <header className="site-header">
          <div className="shell header-inner">
            <Link href="/blog" className="wordmark" aria-label="Tutorjones Journal home">
              <Image src="/logo.PNG" alt="" width={42} height={42} className="wordmark-logo" />
              <span>Tutorjones<small>THE STUDY JOURNAL</small></span>
            </Link>
            <nav aria-label="Main navigation">
              <div className="desktop-site-nav">
                <Link href="/?page=home" className="nav-link">Home</Link>
                <Link href="/?page=services" className="nav-link">Services</Link>
                <Link href="/?page=howitworks" className="nav-link">How It Works</Link>
                <Link href="/?page=whyus" className="nav-link">Why Us</Link>
                <Link href="/?page=whyus" className="nav-link">Reviews</Link>
                <Link href="/blog" className="nav-link nav-current" aria-current="page">Blogs</Link>
                <Link href="/?page=contact" className="nav-link">Contact</Link>
                {admin && (
                  <Link href="/admin" className="nav-admin">Editorial desk <span aria-hidden="true">↗</span></Link>
                )}
              </div>
              <details className="mobile-site-menu">
                <summary>Menu</summary>
                <div className="mobile-site-links">
                  <Link href="/?page=home">Home</Link>
                  <Link href="/?page=services">Services</Link>
                  <Link href="/?page=howitworks">How It Works</Link>
                  <Link href="/?page=whyus">Why Us</Link>
                  <Link href="/?page=whyus">Reviews</Link>
                  <Link href="/blog" aria-current="page">Blogs</Link>
                  <Link href="/?page=contact">Contact</Link>
                </div>
              </details>
            </nav>
          </div>
        </header>
        <main>{children}</main>
        <footer className="site-footer">
          <div className="shell footer-inner">
            <Link href="/blog" className="footer-mark">Tutorjones <span>Journal</span></Link>
            <p>Thoughtful study, one session at a time.</p>
            <span className="footer-note">Independent editorial content</span>
          </div>
        </footer>
      </body>
    </html>
  );
}
