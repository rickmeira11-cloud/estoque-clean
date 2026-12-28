'use client'
import { useEffect, useState, useRef } from 'react'
import { createClient } from '@/lib/supabase/client'
import { useProfile } from '@/hooks/useProfile'
import { useUnsavedGuard } from '@/hooks/useUnsavedGuard'
import { parseNFe, NFeError, type NFeData, type NFeItem } from '@/lib/nfe-parser'
import PageHeader from '@/components/ui/PageHeader'
import Button from '@/components/ui/Button'
import Card from '@/components/ui/Card'
import Icon from '@/components/ui/Icon'
import StatusBadge from '@/components/ui/StatusBadge'

type Product = { id: string; name: string; barcode: string | null; unit: string | null }

export default function NfePage() {
  const { profile } = useProfile()
  const [nfe,       setNfe]       = useState<NFeData | null>(null)
  const [products,  setProducts]  = useState<Product[]>([])
  const [locations, setLocations] = useState<{ id: string; name: string }[]>([])
  const [locationId,setLocationId]= useState('')
  const [importing, setImporting] = useState(false)
  const [success,   setSuccess]   = useState('')
  const [error,     setError]     = useState('')
  const [chave,     setChave]     = useState('')
  const [loadingChave, setLoadingChave] = useState(false)
  useUnsavedGuard(!!nfe || chave.trim() !== '')
  const fileRef = useRef<HTMLInputElement>(null)

  useEffect(() => { if (profile?.church_id) loadBase() }, [profile?.church_id])

  async function loadBase() {
    const sb = createClient()
    const [{ data: prods }, { data: locs }] = await Promise.all([
      sb.from('products').select('id,name,barcode,unit').eq('church_id', profile!.church_id).eq('is_active', true).order('name'),
      sb.from('locations').select('id,name').eq('church_id', profile!.church_id).eq('is_active', true).order('name'),
    ])
    if (prods) setProducts(prods as Product[])
    if (locs)  setLocations(locs)
    if (locs && locs.length === 1) setLocationId(locs[0].id)
  }

  // Casamento automático só com certeza: código de barras igual ou nome igual
  // (ignorando maiúsculas, acentos e espaços). O resto fica pendente para escolha manual.
  function matchItems(items: NFeItem[]): NFeItem[] {
    const normalize = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/\s+/g, '')
    return items.map(item => {
      const byEan = item.cEAN && item.cEAN !== '0' && item.cEAN !== 'SEM GTIN'
        ? products.find(p => p.barcode === item.cEAN)
        : undefined
      // Dois produtos com o mesmo nome: ambíguo, não escolhe
      const sameName = products.filter(p => normalize(p.name) === normalize(item.xProd))
      const found = byEan ?? (sameName.length === 1 ? sameName[0] : undefined)
      return found
        ? { ...item, matched: { id: found.id, name: found.name }, selectedProductId: found.id, manual: false }
        : { ...item, matched: null, selectedProductId: '', manual: false }
    })
  }

  // Lê o XML e abre a conferência; em caso de erro mostra o motivo e mantém a tela de envio
  function openXml(xml: string) {
    try {
      const parsed = parseNFe(xml)
      parsed.items = matchItems(parsed.items)
      setError('')
      setNfe(parsed)
    } catch (e) {
      setError(e instanceof NFeError ? e.message : 'Não foi possível processar o XML.')
    }
  }

  function readFile(file: File) {
    setError('')
    if (!/\.xml$/i.test(file.name)) { setError(`"${file.name}" não é um arquivo .xml.`); return }
    const reader = new FileReader()
    reader.onload = ev => openXml(ev.target?.result as string)
    reader.onerror = () => setError(`Não foi possível ler o arquivo "${file.name}".`)
    reader.readAsText(file, 'UTF-8')
  }

  function handleFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]
    if (file) readFile(file)
    e.target.value = '' // permite reenviar o mesmo arquivo depois de corrigir
  }

  async function fetchByChave() {
    if (chave.replace(/\D/g, '').length !== 44) { setError('Chave deve ter 44 dígitos'); return }
    setLoadingChave(true); setError('')
    try {
      // Tentar buscar XML via API da SEFAZ (ambiente nacional)
      const key = chave.replace(/\D/g, '')
      const res = await fetch(`/api/nfe?chave=${key}`)
      const data = await res.json()
      if (data.xml) {
        openXml(data.xml)
      } else {
        setError(data.error || 'Não foi possível consultar a NF-e. Faça o upload do XML manualmente.')
      }
    } catch {
      setError('Erro ao consultar SEFAZ. Faça o upload do XML manualmente.')
    }
    setLoadingChave(false)
  }

  function updateItemProduct(idx: number, productId: string) {
    if (!nfe) return
    const prod = products.find(p => p.id === productId)
    const newItems = nfe.items.map((item, i) =>
      i === idx ? { ...item, selectedProductId: productId, manual: true, matched: prod ? { id: prod.id, name: prod.name } : null } : item
    )
    setNfe({ ...nfe, items: newItems })
  }

  async function handleImport() {
    if (!nfe) return
    if (!locationId) { setError('Selecione o depósito de destino'); return }
    const toImport = nfe.items.filter(i => i.selectedProductId)
    if (toImport.length === 0) { setError('Nenhum produto selecionado para importar'); return }

    const zero = toImport.find(i => Math.round(i.qCom) < 1)
    if (zero) { setError(`"${zero.xProd}" tem quantidade ${zero.qCom} ${zero.uCom}, que vira 0 no estoque (só aceita números inteiros). Marque o item como ignorado ou lance manualmente.`); return }

    setImporting(true); setError('')
    const sb = createClient()

    // mesma nota não entra duas vezes
    const { data: jaImportada, error: errDup } = await sb.from('stock_movements')
      .select('id').eq('church_id', profile!.church_id).eq('nfe_key', nfe.chave).limit(1)
    if (errDup) { setError('Não foi possível conferir se a nota já foi importada: ' + errDup.message); setImporting(false); return }
    if (jaImportada && jaImportada.length > 0) {
      setError(`A NF-e ${nfe.nNF} (chave ${nfe.chave}) já foi importada antes. Nada foi gravado para não duplicar o estoque.`)
      setImporting(false); return
    }

    const movements = toImport.map(item => ({
      church_id:   profile!.church_id,
      product_id:  item.selectedProductId!,
      type:        'in' as const,
      quantity:    Math.round(item.qCom),
      location_id: locationId,
      unit_cost:   item.vUnCom || null,
      supplier:    nfe.supplier || null,
      supplier_cnpj: nfe.cnpj.replace(/\D/g, '') || null,
      nfe_key:       nfe.chave,
      nfe_number:    nfe.nNF,
      nfe_issued_at: nfe.dhEmi || null,
      nfe_item:      item.nItem,
      note:        `NF-e ${nfe.nNF} — ${item.xProd}`,
    }))

    const { error: err } = await sb.from('stock_movements').insert(movements)
    if (err) {
      setError(err.code === '23505' ? `A NF-e ${nfe.nNF} já foi importada antes. Nada foi gravado para não duplicar o estoque.` : err.message)
      setImporting(false); return
    }

    setSuccess(`${toImport.length} item(s) importados com sucesso da NF-e ${nfe.nNF}!`)
    setNfe(null); setChave('')
    if (fileRef.current) fileRef.current.value = ''
    setImporting(false)
    setTimeout(() => setSuccess(''), 5000)
  }

  const matched   = nfe?.items.filter(i => i.matched) || []
  const unmatched = nfe?.items.filter(i => !i.matched) || []
  const selected  = nfe?.items.filter(i => i.selectedProductId) || []

  return (
    <div className="ui-page ui-page-wide">
      <PageHeader title="Importar NF-e" description="Importe notas fiscais para lançar entradas automaticamente" />

      {success && (
        <div className="ui-alert ui-alert-success" role="status"><Icon name="success" />{success}</div>
      )}
      {error && (
        <div className="ui-alert ui-alert-danger" role="alert">{error}</div>
      )}

      {!nfe && (
        <div className="stack-mobile" style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '16px' }}>
          {/* Upload XML */}
          <Card style={{ border: '2px dashed var(--border)', padding: 'var(--space-6)', textAlign: 'center', cursor: 'pointer' }}
            onClick={() => fileRef.current?.click()}
            onDragOver={e => e.preventDefault()}
            onDrop={e => { e.preventDefault(); const f = e.dataTransfer.files[0]; if (f) readFile(f) }}>
            <div style={{ marginBottom: 'var(--space-3)', color: 'var(--text-3)' }}><Icon name="file" size={32} /></div>
            <div style={{ fontSize: '14px', fontWeight: '600', color: 'var(--text-1)', marginBottom: '6px' }}>Upload do XML</div>
            <div style={{ fontSize: '12px', color: 'var(--text-3)', marginBottom: '16px' }}>Arraste ou clique para selecionar o arquivo .xml da NF-e</div>
            <Button variant="primary" icon="upload">Selecionar arquivo</Button>
            <input ref={fileRef} type="file" accept=".xml" style={{ display: 'none' }} onChange={handleFile}/>
          </Card>

          {/* Chave da nota */}
          <Card style={{ padding: 'var(--space-6)' }}>
            <div style={{ marginBottom: 'var(--space-3)', textAlign: 'center', color: 'var(--text-3)' }}><Icon name="key" size={32} /></div>
            <div style={{ fontSize: '14px', fontWeight: '600', color: 'var(--text-1)', marginBottom: '6px', textAlign: 'center' }}>Chave da NF-e</div>
            <div style={{ fontSize: '12px', color: 'var(--text-3)', marginBottom: '16px', textAlign: 'center' }}>Digite os 44 dígitos da chave de acesso</div>
            <input value={chave} onChange={e => setChave(e.target.value.replace(/\D/g, '').slice(0, 44))}
              placeholder="00000000000000000000000000000000000000000000"
              style={{ fontFamily: 'var(--font-mono)', fontSize: '11px', letterSpacing: '0.05em', marginBottom: '10px' }}/>
            <div style={{ fontSize: '11px', color: 'var(--text-3)', marginBottom: '12px', textAlign: 'center' }}>
              {chave.length}/44 dígitos
            </div>
            <Button variant="primary" icon="search" onClick={fetchByChave} disabled={chave.length !== 44 || loadingChave} style={{ width: '100%' }}>
              {loadingChave ? 'Consultando SEFAZ...' : 'Consultar NF-e'}
            </Button>
          </Card>
        </div>
      )}

      {nfe && (
        <div>
          {/* Info da NF-e */}
          <Card className="ui-mb" style={{ borderLeft: '3px solid var(--brand)', display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: 'var(--space-3)' }}>
            <div>
              <div style={{ fontSize: '14px', fontWeight: '600', color: 'var(--text-1)' }}>{nfe.supplier}</div>
              <div style={{ fontSize: '12px', color: 'var(--text-3)', marginTop: '3px' }}>
                CNPJ: {nfe.cnpj} · NF-e nº {nfe.nNF}
                {nfe.dhEmi && ` · ${new Date(nfe.dhEmi).toLocaleDateString('pt-BR')}`}
              </div>
            </div>
            <div style={{ display: 'flex', gap: '12px', alignItems: 'center' }}>
              <StatusBadge tone="success">{matched.length} casados</StatusBadge>
              {unmatched.length > 0 && <StatusBadge tone="warning">{unmatched.length} pendente(s)</StatusBadge>}
              <Button size="sm" icon="close" onClick={() => { setNfe(null); if (fileRef.current) fileRef.current.value = '' }}>Cancelar</Button>
            </div>
          </Card>

          {/* Deposito */}
          <Card className="ui-mb" style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-4)', flexWrap: 'wrap' }}>
            <div style={{ flex: 1, minWidth: '200px' }}>
              <label className="ui-label">Depósito de destino *</label>
              <select value={locationId} onChange={e => setLocationId(e.target.value)}>
                <option value="">Selecione o depósito...</option>
                {locations.map(l => <option key={l.id} value={l.id}>{l.name}</option>)}
              </select>
            </div>
            <div style={{ fontSize: '13px', color: 'var(--text-3)' }}>
              <strong style={{ color: 'var(--ok)' }}>{selected.length}</strong> item(s) serão importados
              {unmatched.length > 0 && <span style={{ color: 'var(--low)' }}> · {unmatched.length} pendente(s) ficarão de fora</span>}
            </div>
            <Button variant="primary" icon="success" onClick={handleImport} disabled={importing || !locationId || selected.length === 0}
              style={selected.length > 0 && locationId ? { background: 'var(--ok)' } : undefined}>
              {importing ? 'Importando...' : `Importar ${selected.length} item(s)`}
            </Button>
          </Card>

          {/* Tabela de itens */}
          <Card className="ui-estoque">
            <table className="ui-plain-table">
              <thead>
                <tr>
                  {['Produto na NF-e', 'EAN', 'Qtd', 'Valor unit.', 'Total', 'Produto no sistema', 'Status'].map(h => <th key={h}>{h}</th>)}
                </tr>
              </thead>
              <tbody>
                {nfe.items.map((item, idx) => (
                  <tr key={idx} style={{ background: item.selectedProductId ? 'var(--ok-dim)' : 'var(--empty-dim)' }}>
                    <td style={{ padding: '10px 12px', fontSize: '12px', color: 'var(--text-1)', maxWidth: '180px' }}>
                      <div style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }} title={item.xProd}>{item.xProd}</div>
                    </td>
                    <td style={{ padding: '10px 12px', fontSize: '11px', color: 'var(--text-3)', fontFamily: 'var(--font-mono)' }}>
                      {item.cEAN && item.cEAN !== '0' && item.cEAN !== 'SEM GTIN' ? item.cEAN : '—'}
                    </td>
                    <td style={{ padding: '10px 12px', fontSize: '13px', fontWeight: '600', color: 'var(--text-1)', fontFamily: 'var(--font-mono)' }}>
                      {item.qCom} {item.uCom}
                    </td>
                    <td style={{ padding: '10px 12px', fontSize: '12px', color: 'var(--ok)', fontFamily: 'var(--font-mono)' }}>
                      R$ {item.vUnCom.toFixed(2)}
                    </td>
                    <td style={{ padding: '10px 12px', fontSize: '12px', fontWeight: '600', color: 'var(--brand-light)', fontFamily: 'var(--font-mono)' }}>
                      R$ {(item.qCom * item.vUnCom).toFixed(2)}
                    </td>
                    <td style={{ padding: '10px 12px', minWidth: '200px' }}>
                      <select value={item.selectedProductId || ''} onChange={e => updateItemProduct(idx, e.target.value)}
                        style={{ fontSize: '12px', padding: '4px 8px' }}>
                        <option value="">— Não importar —</option>
                        {products.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
                      </select>
                    </td>
                    <td style={{ padding: '10px 12px', textAlign: 'center' }}>
                      {item.selectedProductId
                        ? <StatusBadge tone={item.manual ? 'info' : 'success'}>{item.manual ? 'Manual' : 'Auto'}</StatusBadge>
                        : <StatusBadge tone="warning">Pendente</StatusBadge>}
                    </td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr>
                  <td colSpan={4} style={{ padding: '10px 12px', fontSize: '12px', fontWeight: '600', color: 'var(--text-2)' }}>
                    Total da nota ({nfe.items.length} itens)
                  </td>
                  <td style={{ padding: '10px 12px', fontSize: '13px', fontWeight: '700', color: 'var(--brand-light)', fontFamily: 'var(--font-mono)' }}>
                    R$ {nfe.items.reduce((s, i) => s + i.qCom * i.vUnCom, 0).toFixed(2)}
                  </td>
                  <td colSpan={2}/>
                </tr>
              </tfoot>
            </table>
          </Card>
        </div>
      )}
    </div>
  )
}
