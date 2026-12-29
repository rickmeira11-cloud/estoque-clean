import { defineConfig } from '@playwright/test'

// Teste de ponta a ponta no navegador real, SÓ das telas que não exigem login.
// O servidor sobe com valores de mentira do Supabase (como no CI): nada chega ao banco de produção.
const PORTA = 3100
export default defineConfig({
  testDir: './e2e',
  timeout: 30_000,
  retries: process.env.CI ? 1 : 0,
  reporter: 'list',
  use: { channel: 'chromium', baseURL: `http://localhost:${PORTA}`, locale: 'pt-BR', timezoneId: 'America/Sao_Paulo' },
  webServer: {
    command: `npx next dev -p ${PORTA}`,
    url: `http://localhost:${PORTA}/login`,
    reuseExistingServer: !process.env.CI,
    timeout: 120_000,
    env: {
      NEXT_PUBLIC_SUPABASE_URL: 'https://exemplo.supabase.co',
      NEXT_PUBLIC_SUPABASE_ANON_KEY: 'chave-de-mentira-so-para-o-teste',
      SUPABASE_SERVICE_ROLE_KEY: 'chave-de-mentira-so-para-o-teste',
    },
  },
})
