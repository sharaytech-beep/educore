import path from 'node:path';
import type { NextConfig } from 'next';

/** Adresse de l'API vue depuis le serveur Next (dev : localhost ; Kubernetes : le Service interne). */
const apiInternalUrl = process.env.API_INTERNAL_URL ?? 'http://localhost:4000';

const nextConfig: NextConfig = {
  // Image Docker légère (apps/web/Dockerfile) ; la racine du monorepo sert au traçage des dépendances.
  output: 'standalone',
  outputFileTracingRoot: path.join(__dirname, '../../'),
  poweredByHeader: false,
  reactStrictMode: true,
  transpilePackages: [
    '@educore/ui',
    '@educore/shared',
    '@educore/validation',
    '@educore/permissions',
  ],
  // En développement, /api passe par Next pour garder le même domaine (cookie de session, pas de CORS).
  // En production, l'Ingress envoie /api directement à l'API.
  async rewrites() {
    return [{ source: '/api/:path*', destination: `${apiInternalUrl}/api/:path*` }];
  },
};

export default nextConfig;
