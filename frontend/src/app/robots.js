

export default function robots() {
  return {
    rules: {
      userAgent: "*",
      allow: "/",
      // SESUAIKAN dengan rute admin / keranjang / checkout tokomu
      disallow: ["/admin", "/owner", "/auth", "/checkout"],
    },
    sitemap: `https://www.lexeacamera.com/sitemap.xml`,
  };
}
