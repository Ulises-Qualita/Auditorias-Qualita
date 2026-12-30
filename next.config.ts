import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // El título y la imagen para compartir van siempre en el <head>. Por defecto
  // Next solo lo hace con los bots que conoce y a los demás se los manda al
  // final del <body>, donde una app que arma la vista previa no los encuentra.
  htmlLimitedBots: /.*/,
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
