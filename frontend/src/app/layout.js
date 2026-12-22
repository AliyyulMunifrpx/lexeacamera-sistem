import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";
import Providers from "./providers.jsx";
import { Toaster } from "react-hot-toast";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

const API_URL = (process.env.NEXT_PUBLIC_API_URL ?? "").replace(/\/+$/, "");
const SITE_URL =
  process.env.NEXT_PUBLIC_FRONTEND_URL ?? "https://www.lexeacamera.com";
const FALLBACK_NAME = "lexeaCamera";

// ISI SENDIRI. Ini yang dibaca Google untuk pencarian lokal.
const LOCAL = {
  city: "Semarang",
  region: "Jawa Tengah",
  street: "Jl. Jolotundo No.16, RT.05/RW.02, Sambirejo, Kec. Gayamsari, Kota Semarang, Jawa Tengah 50166", // alamat jalan lengkap
  postalCode: "50166",
  phone: "+6282120700051", // format internasional
  latitude: -6.985484294615967,
  longitude: 110.44579366671095,
  //-6.985484294615967, 110.44579366671095
  // Isi sesuai jam buka asli. Hapus kalau belum pasti.
  hours: [
    { days: ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"], opens: "10:00", closes: "20:00" },
  ],
  sameAs: [
     "https://www.instagram.com/lexeacamera",
     "https://maps.app.goo.gl/iNLZbBNJfz69AQwm7",
  ],
};

async function getStore() {
  try {
    const response = await fetch(`${API_URL}/public/store`, {
      next: { revalidate: 300 },
      signal: AbortSignal.timeout(4000),
    });
    if (!response.ok) return null;
    const json = await response.json();
    return json?.data ?? null;
  } catch {
    return null;
  }
}

export async function generateMetadata() {
  const store = await getStore();

  const name = store?.name?.trim() || FALLBACK_NAME;
  const title = `${name} | Toko Kamera Semarang, Jual Kamera Baru & Bekas`;
  const description = `Toko kamera di Semarang: jual kamera baru dan bekas, mirrorless, DSLR, lensa, tripod, dan aksesoris. Cek harga, stok, dan promo terbaru ${name}.`;
  const image = store?.main_banner_url || store?.logo_url || null;

  return {
    metadataBase: new URL(SITE_URL),
    title: { default: title, template: `%s | ${name}` },
    description,
    applicationName: name,
    keywords: [
      name,
      "toko kamera semarang",
      "jual kamera semarang",
      "kamera bekas semarang",
      "kamera second semarang",
      "kamera murah semarang",
      "jual beli kamera semarang",
      "kamera mirrorless semarang",
      "kamera DSLR semarang",
      "lensa kamera semarang",
      "tripod semarang",
      "aksesoris kamera semarang",
      "kamera baru semarang",
    ],
    category: "shopping",
    verification: {
      google: "IA1bJcWts-4JglYFFi1WfQK6_keG3VFMnn9w8Wp9gzs",
    },   
    icons: store?.logo_url
      ? { icon: store.logo_url, apple: store.logo_url }
      : undefined,
    openGraph: {
      type: "website",
      locale: "id_ID",
      siteName: name,
      title,
      description,
      url: "/",
      images: image ? [{ url: image, alt: `${name} toko kamera Semarang` }] : undefined,
    },
    twitter: {
      card: image ? "summary_large_image" : "summary",
      title,
      description,
      images: image ? [image] : undefined,
    },
    robots: {
      index: true,
      follow: true,
      googleBot: { index: true, follow: true, "max-image-preview": "large", "max-snippet": -1 },
    },
    other: {
      "geo.region": "ID-JT",
      "geo.placename": LOCAL.city,
    },
    formatDetection: { telephone: false, email: false, address: false },
  };
}

export const viewport = { width: "device-width", initialScale: 1 };

export default async function RootLayout({ children }) {
  const store = await getStore(); // fetch yang sama, di-cache Next
  const name = store?.name?.trim() || FALLBACK_NAME;

  const jsonLd = {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "ElectronicsStore",
        "@id": `${SITE_URL}/#store`,
        name,
        url: SITE_URL,
        image: store?.main_banner_url || store?.logo_url || undefined,
        logo: store?.logo_url || undefined,
        description: `Toko kamera di ${LOCAL.city}, jual kamera baru dan bekas, lensa, tripod, dan aksesoris.`,
        telephone: LOCAL.phone,
        priceRange: "$$",
        address: {
          "@type": "PostalAddress",
          streetAddress: LOCAL.street,
          addressLocality: LOCAL.city,
          addressRegion: LOCAL.region,
          postalCode: LOCAL.postalCode,
          addressCountry: "ID",
        },
        geo: {
          "@type": "GeoCoordinates",
          latitude: LOCAL.latitude,
          longitude: LOCAL.longitude,
        },
        areaServed: { "@type": "City", name: LOCAL.city },
        openingHoursSpecification: LOCAL.hours.map((h) => ({
          "@type": "OpeningHoursSpecification",
          dayOfWeek: h.days,
          opens: h.opens,
          closes: h.closes,
        })),
        sameAs: LOCAL.sameAs.length ? LOCAL.sameAs : undefined,
      },
      {
        "@type": "WebSite",
        "@id": `${SITE_URL}/#website`,
        url: SITE_URL,
        name,
        inLanguage: "id-ID",
      },
    ],
  };

  return (
    <html
      lang="id"
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
    >
      <body className="relative isolate min-h-full flex flex-col bg-primary">
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{
            __html: JSON.stringify(jsonLd).replace(/</g, "\\u003c"),
          }}
        />
        <Toaster />
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
