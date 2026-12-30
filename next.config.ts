import type { NextConfig } from 'next'

const nextConfig: NextConfig = {
  // Pagina publica de relatorios (link secreto): nada em cache, fora de buscadores e sem referrer.
  async headers() {
    return [{
      source: '/p',
      headers: [
        { key: 'Cache-Control', value: 'no-store, max-age=0' },
        { key: 'X-Robots-Tag', value: 'noindex, nofollow, noarchive' },
        { key: 'Referrer-Policy', value: 'no-referrer' },
        { key: 'X-Content-Type-Options', value: 'nosniff' },
      ],
    }]
  },
}

export default nextConfig
