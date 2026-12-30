// Pagina publica de relatorios (link secreto). Fora do grupo (app): sem menu, sem login. O token vem no fragmento (#).
import type { Metadata } from 'next'
import PainelPublico from '@/components/relatorio-publico/PainelPublico'

export const metadata: Metadata = {
  title: 'Relatórios',
  robots: { index: false, follow: false, nocache: true, noarchive: true },
  referrer: 'no-referrer',
}

export default function PaginaPublica() {
  return <PainelPublico />
}
