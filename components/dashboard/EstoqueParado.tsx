'use client'
import { useEffect, useState } from 'react'
import Link from 'next/link'
import { createClient } from '@/lib/supabase/client'
import { avisoEstoqueParado } from '@/lib/estoque-parado'

// Aviso discreto quando o estoque não recebe movimentação há muito tempo.
export default function EstoqueParado({ churchId, link = true }: { churchId: string; link?: boolean }) {
  const [msg, setMsg] = useState<string | null>(null)
  useEffect(() => {
    let alive = true
    createClient().from('stock_movements').select('created_at').eq('church_id', churchId)
      .order('created_at', { ascending: false }).limit(1)
      .then(({ data, error }) => { if (alive && !error) setMsg(avisoEstoqueParado((data as { created_at: string }[] | null)?.[0]?.created_at ?? null)) })
    return () => { alive = false }
  }, [churchId])
  if (!msg) return null
  return (
    <div role="status" style={{ marginBottom: '14px', padding: '10px 14px', borderRadius: '8px', background: 'var(--low-dim)', color: 'var(--low)', fontSize: '13px', display: 'flex', justifyContent: 'space-between', gap: '12px', flexWrap: 'wrap' }}>
      <span>{msg}</span>
      {link && <Link href="/movimentacoes" style={{ color: 'inherit', fontWeight: 600 }}>Registrar movimentação →</Link>}
    </div>
  )
}
