import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  // PGlite (banco local de desenvolvimento) roda como pacote externo do Node.
  serverExternalPackages: ['@electric-sql/pglite'],
  experimental: {
    // 4 fotos do checklist. Na Vercel o limite da plataforma é 4,5 MB por
    // requisição; por isso as fotos são comprimidas no navegador antes do envio.
    serverActions: { bodySizeLimit: '25mb' },
  },
  poweredByHeader: false,
};

export default nextConfig;
