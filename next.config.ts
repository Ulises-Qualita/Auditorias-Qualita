import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Nadie puede meter el sitio dentro de otra página (para robar clics), y la
  // dirección del informe, que lleva su clave, no viaja a otros sitios.
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "X-Frame-Options", value: "SAMEORIGIN" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
        ],
      },
    ];
  },
};

export default nextConfig;
