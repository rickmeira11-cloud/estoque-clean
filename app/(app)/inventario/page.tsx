'use client'
import BarcodeScanner from '@/components/BarcodeScanner'
import { confirmDialog } from '@/components/ConfirmDialog'
import PageHeader from '@/components/ui/PageHeader'
import Button from '@/components/ui/Button'
import Card from '@/components/ui/Card'
import Modal from '@/components/ui/Modal'
import Icon from '@/components/ui/Icon'
import Table from '@/components/ui/Table'
import StatusBadge from '@/components/ui/StatusBadge'
import { useEffect, useState, useRef } from 'react'
import { useRouter } from 'next/navigation'
import { createClient } from '@/lib/supabase/client'
import { useProfile } from '@/hooks/useProfile'

type Inventory = {
  id: string
  name: string
  status: 'open' | 'closed'
  opened_at: string
  closed_at: string | null
  notes: string | null
}

type InventoryItem = {
  id: string
  product_id: string
  location_id: string
  expected_qty: number
  counted_qty: number | null
  difference: number
  product: { name: string; category: string | null; unit: string | null }
  location: { name: string }
}

export default function InventarioFisicoPage() {
  const { profile, isAdmin } = useProfile()
  const router = useRouter()
  const [inventories, setInventories] = useState<Inventory[]>([])
  const [selected,    setSelected]    = useState<Inventory | null>(null)
  const [items,       setItems]       = useState<InventoryItem[]>([])
  const [loading,     setLoading]     = useState(true)
  const [saving,      setSaving]      = useState(false)
  const [error,       setError]       = useState<string | null>(null)
  const [success,     setSuccess]     = useState(false)
  const [showNew,     setShowNew]     = useState(false)
  const [newName,     setNewName]     = useState('')
  const [newNotes,    setNewNotes]    = useState('')
  const [filterLoc,   setFilterLoc]   = useState('all')
  const [locations,   setLocations]   = useState<{id:string,name:string}[]>([])
  const [scanMode,    setScanMode]    = useState(false)
  const [scanBarcode, setScanBarcode] = useState('')
  const [scanQty,     setScanQty]     = useState('1')
  const [scanMsg,     setScanMsg]     = useState('')
  const [scanError2,  setScanError2]  = useState('')
  const [scanning2,   setScanning2]   = useState(false)
  const barcodeInputRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    if (!profile?.church_id) return
    loadInventories()
  }, [profile?.church_id])


  async function submitScanCount() {
    if (!scanBarcode.trim()) { setScanError2('Informe o código de barras'); return }
    const qty = parseInt(scanQty)
    if (isNaN(qty) || qty < 0) { setScanError2('Quantidade inválida'); return }

    // Buscar produto pelo barcode
    const { data: prod } = await createClient()
      .from('products')
      .select('id,name')
      .eq('church_id', profile!.church_id)
      .eq('barcode', scanBarcode.trim())
      .eq('is_active', true)
      .maybeSingle()

    if (!prod) {
      if (await confirmDialog({ title: 'Produto não encontrado', message: 'Nenhum produto com o código "' + scanBarcode + '".\nDeseja cadastrar agora?', confirmLabel: 'Cadastrar', danger: false })) {
        router.push('/estoque?barcode=' + encodeURIComponent(scanBarcode))
      } else {
        setScanError2('Produto não encontrado: ' + scanBarcode)
      }
      return
    }

    // Buscar item do inventario para este produto
    const matchItems = items.filter(i => i.product_id === prod.id)
    if (matchItems.length === 0) { setScanError2('Produto "' + prod.name + '" não está neste inventário'); return }

    // Se tem apenas um deposito, atualizar direto
    if (matchItems.length === 1) {
      await updateCount(matchItems[0].id, qty)
      setScanMsg(prod.name + ' — ' + qty + ' unidades registradas ✓')
      setScanBarcode(''); setScanQty('1'); setScanError2('')
      setTimeout(() => setScanMsg(''), 3000)
    } else {
      // Multiplos depositos — mostrar selecao
      setScanError2('Produto em ' + matchItems.length + ' depósitos. Use a tabela para informar.')
    }
  }

  async function loadInventories() {
    setLoading(true)
    const sb = createClient()
    const [{ data: invs }, { data: locs }] = await Promise.all([
      sb.from('physical_inventories')
        .select('*')
        .eq('church_id', profile!.church_id)
        .order('opened_at', { ascending: false }),
      sb.from('locations')
        .select('id,name')
        .eq('church_id', profile!.church_id)
        .eq('is_active', true)
        .order('name'),
    ])
    if (invs) setInventories(invs as Inventory[])
    if (locs) setLocations(locs)
    setLoading(false)
  }

  async function loadItems(invId: string) {
    const { data } = await createClient()
      .from('physical_inventory_items')
      .select('*,product:products(name,category,unit),location:locations(name)')
      .eq('inventory_id', invId)
      .order('location(name)', { ascending: true })
    if (data) setItems(data as InventoryItem[])
  }

  async function openInventory() {
    if (!newName.trim()) { setError('Informe um nome para o inventário'); return }
    setSaving(true); setError(null)
    const sb = createClient()

    // Criar inventario
    const { data: inv, error: invErr } = await sb
      .from('physical_inventories')
      .insert({
        church_id: profile!.church_id,
        name: newName.trim(),
        notes: newNotes || null,
        opened_by: profile!.id,
        status: 'open',
      })
      .select()
      .single()

    if (invErr || !inv) { setError(invErr?.message || 'Erro ao criar inventário'); setSaving(false); return }

    // Buscar saldo atual por produto/deposito via view
    const { data: balData } = await sb
      .from('product_location_balance')
      .select('product_id,location_id,location_quantity')
      .eq('church_id', profile!.church_id)

    if (balData && balData.length > 0) {
      const itemsToInsert = balData.map((b: any) => ({
        inventory_id: inv.id,
        product_id:   b.product_id,
        location_id:  b.location_id,
        expected_qty: b.location_quantity,
      }))
      await sb.from('physical_inventory_items').insert(itemsToInsert)
    }

    setShowNew(false); setNewName(''); setNewNotes('')
    await loadInventories()
    setSaving(false)
  }

  async function selectInventory(inv: Inventory) {
    setSelected(inv)
    await loadItems(inv.id)
  }

  async function updateCount(itemId: string, qty: number) {
    await createClient()
      .from('physical_inventory_items')
      .update({ counted_qty: qty, counted_by: profile!.id, counted_at: new Date().toISOString() })
      .eq('id', itemId)
    setItems(prev => prev.map(i => i.id === itemId ? { ...i, counted_qty: qty, difference: qty - i.expected_qty } : i))
  }

  async function closeInventory() {
    if (!selected) return
    const uncounted = items.filter(i => i.counted_qty === null).length
    if (uncounted > 0 && !(await confirmDialog({ title: 'Fechar inventário', message: `${uncounted} item(s) não contado(s). Deseja fechar mesmo assim? Itens não contados serão ignorados.`, confirmLabel: 'Fechar mesmo assim' }))) return

    setSaving(true); setError(null)
    const sb = createClient()

    // Gerar ajustes para diferenças (entrada se sobrou, saída se faltou).
    // Vão num único insert: o banco grava todos ou nenhum, então uma recusa não
    // deixa ajuste pela metade e a nova tentativa não aplica nada em dobro.
    const diffs = items.filter(i => i.counted_qty !== null && i.difference !== 0)
    if (diffs.length > 0) {
      const { data: saved, error: adjErr } = await sb.from('stock_movements').insert(diffs.map(i => ({
        church_id:   profile!.church_id,
        product_id:  i.product_id,
        location_id: i.location_id,
        type:        i.difference < 0 ? 'out' : 'in',
        quantity:    Math.abs(i.difference),
        note:        `Ajuste inventário físico: ${i.difference > 0 ? '+' : ''}${i.difference} un`,
      }))).select('id')

      if (adjErr || saved?.length !== diffs.length) {
        // Aponta os itens cuja baixa é maior que o saldo atual do depósito
        const { data: bal } = await sb.from('product_location_balance')
          .select('product_id,location_id,location_quantity')
          .eq('church_id', profile!.church_id)
        const semSaldo = diffs.filter(i => i.difference < 0 && bal &&
          -i.difference > ((bal as any[]).find(b => b.product_id === i.product_id && b.location_id === i.location_id)?.location_quantity ?? 0))
        setError('O inventário NÃO foi fechado: não foi possível gravar os ajustes. ' +
          (adjErr?.message || 'O banco não confirmou todos os ajustes.') +
          (semSaldo.length ? ' Saldo atual menor que a baixa em: ' + semSaldo.map(i => `${i.product.name} (${i.location.name})`).join(', ') + '.' : ''))
        setSaving(false)
        return
      }
    }

    // Fechar inventario
    const { data: closed, error: closeErr } = await sb.from('physical_inventories')
      .update({ status: 'closed', closed_by: profile!.id, closed_at: new Date().toISOString() })
      .eq('id', selected.id)
      .select('id')
    if (closeErr || !closed?.length) {
      setError((diffs.length > 0
        ? 'Os ajustes foram gravados, mas o inventário não foi marcado como fechado. Não clique em "Fechar inventário" de novo, para não ajustar em dobro. '
        : 'O inventário não foi fechado. ') + (closeErr?.message || ''))
      setSaving(false)
      return
    }

    setSuccess(true)
    setTimeout(() => setSuccess(false), 3000)
    setSelected(null); setItems([])
    await loadInventories()
    setSaving(false)
  }

  const filteredItems = filterLoc === 'all' ? items : items.filter(i => i.location.name === filterLoc)
  const totalDiffs = items.filter(i => i.counted_qty !== null && i.difference !== 0).length
  const totalCounted = items.filter(i => i.counted_qty !== null).length

  if (loading) return <div className="ui-page"><PageHeader title="Inventário Físico" /><Card className="ui-empty">Carregando...</Card></div>

  return (
    <div className="ui-page">
      <PageHeader title="Inventário Físico" description="Contagem e reconciliação de estoque"
        action={<div className="ui-head-actions">
          {isAdmin && !selected && <Button variant="primary" icon="add" onClick={() => setShowNew(true)}>Novo inventário</Button>}
          {selected && <>
            <Button icon="back" onClick={() => { setSelected(null); setItems([]) }}>Voltar</Button>
            {selected.status === 'open' && (
              <Button variant={scanMode ? 'primary' : 'secondary'} icon="scan" aria-pressed={scanMode} onClick={() => setScanMode(s => !s)}>{scanMode ? 'Fechar scanner' : 'Modo scanner'}</Button>
            )}
            {selected.status === 'open' && isAdmin && (
              <Button variant="primary" icon="success" onClick={closeInventory} disabled={saving} style={{ background: 'var(--ok)' }}>{saving ? 'Fechando...' : 'Fechar inventário'}</Button>
            )}
          </>}
        </div>} />

      {success && (
        <div className="ui-alert ui-alert-success" role="status"><Icon name="success" />Inventário fechado! Ajustes aplicados ao estoque.</div>
      )}

      {error && (
        <div className="ui-alert ui-alert-danger" role="alert">{error}</div>
      )}

      {/* Formulario novo inventario */}
      {showNew && (
        <Modal title="Novo inventário físico" busy={saving} dirty={!!(newName || newNotes)}
          onClose={() => { setShowNew(false); setNewName(''); setNewNotes('') }}
          footer={<>
            <Button onClick={() => { setShowNew(false); setNewName(''); setNewNotes('') }} disabled={saving}>Cancelar</Button>
            <Button variant="primary" onClick={openInventory} disabled={saving}>{saving ? 'Criando...' : 'Abrir inventário'}</Button>
          </>}>
          <div className="form-2col" style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px', marginBottom: '12px' }}>
            <div>
              <label className="ui-label">Nome *</label>
              <input value={newName} onChange={e => setNewName(e.target.value)} placeholder="Ex: Inventário Maio 2026"/>
            </div>
            <div>
              <label className="ui-label">Observações</label>
              <input value={newNotes} onChange={e => setNewNotes(e.target.value)} placeholder="Opcional"/>
            </div>
          </div>
        </Modal>
      )}

      {/* Lista de inventarios */}
      {!selected && (
        <div>
          {inventories.length === 0 ? (
            <Card className="ui-empty">
              Nenhum inventário físico realizado ainda.
              {isAdmin && <div style={{ marginTop: 'var(--space-2)' }}>Clique em "Novo inventário" para começar.</div>}
            </Card>
          ) : (
            <Table
              rows={inventories}
              rowKey={inv => inv.id}
              onRowClick={inv => selectInventory(inv)}
              columns={[
                { header: 'Nome', kind: 'primary', sortValue: inv => inv.name, cell: inv => <>{inv.name}{inv.notes && <div style={{ fontSize: '11px', fontWeight: 400, color: 'var(--text-3)' }}>{inv.notes}</div>}</> },
                { header: 'Aberto em', sortValue: inv => inv.opened_at, cell: inv => new Date(inv.opened_at).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' }) },
                { header: 'Fechado em', cell: inv => inv.closed_at ? new Date(inv.closed_at).toLocaleDateString('pt-BR') : '—' },
                { header: 'Status', align: 'center', cell: inv => <StatusBadge tone={inv.status === 'open' ? 'info' : 'neutral'}>{inv.status === 'open' ? 'Em andamento' : 'Fechado'}</StatusBadge> },
                { header: 'Ações', kind: 'actions', cell: inv => <Button size="sm" onClick={() => selectInventory(inv)}>Abrir</Button> },
              ]}
            />
          )}
        </div>
      )}

      {/* Contagem do inventario selecionado */}
      {selected && (
        <div>
          {/* Info + progresso */}
          <Card className="ui-mb">
            <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: '12px' }}>
              <div>
                <div style={{ fontSize: '16px', fontWeight: '600', color: 'var(--text-1)' }}>{selected.name}</div>
                <div style={{ fontSize: '12px', color: 'var(--text-3)', marginTop: '3px' }}>
                  {totalCounted} de {items.length} itens contados · {totalDiffs} diferença(s) encontrada(s)
                </div>
              </div>
              <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
                <select value={filterLoc} onChange={e => setFilterLoc(e.target.value)} style={{ padding: '5px 10px', borderRadius: '6px', border: '1px solid var(--border)', background: 'var(--bg-3)', color: 'var(--text-1)', fontSize: '12px' }}>
                  <option value="all">Todos os depósitos</option>
                  {locations.map(l => <option key={l.id} value={l.name}>{l.name}</option>)}
                </select>
              </div>
            </div>
            {/* Barra de progresso */}
            <div style={{ marginTop: '12px', height: '4px', borderRadius: '99px', background: 'var(--bg-3)', overflow: 'hidden' }}>
              <div style={{ height: '100%', borderRadius: '99px', background: 'var(--brand)', width: `${items.length > 0 ? (totalCounted / items.length) * 100 : 0}%`, transition: 'width 0.3s' }}/>
            </div>
          </Card>

          {/* Painel modo scanner */}
          {scanMode && selected.status === 'open' && (
            <Card className="ui-mb" style={{ borderColor: 'var(--brand)' }}>
              <div style={{ fontSize:'13px', fontWeight:'600', color:'var(--text-1)', marginBottom:'12px', display:'flex', alignItems:'center', gap:'8px' }}>
                <Icon name="scan" size={14} />
                Modo scanner — escaneie ou digite o código
              </div>
              <div style={{ display:'flex', gap:'8px', flexWrap:'wrap', alignItems:'flex-end' }}>
                <div style={{ flex:'1', minWidth:'160px' }}>
                  <label className="ui-label">Código de barras</label>
                  <div style={{ display:'flex', gap:'6px' }}>
                    <input ref={barcodeInputRef} value={scanBarcode} onChange={e => setScanBarcode(e.target.value)}
                      onKeyDown={e => e.key === 'Enter' && submitScanCount()}
                      placeholder="Ex: 7891000100103" style={{ flex:1 }}/>
                    <Button icon="scan" onClick={() => { setScanError2(''); setScanning2(true) }} title="Ler com a câmera" aria-label="Ler com a câmera" />
                  </div>
                </div>
                <div style={{ width:'100px' }}>
                  <label className="ui-label">Quantidade</label>
                  <input type="number" min="0" value={scanQty} onChange={e => setScanQty(e.target.value)}
                    onKeyDown={e => e.key === 'Enter' && submitScanCount()}/>
                </div>
                <Button variant="primary" onClick={submitScanCount}>Registrar</Button>
              </div>
              {scanMsg && <div className="ui-alert ui-alert-success" role="status" style={{ margin:'var(--space-3) 0 0' }}>{scanMsg}</div>}
              {scanError2 && <div className="ui-alert ui-alert-danger" role="alert" style={{ margin:'var(--space-3) 0 0' }}>{scanError2}</div>}
            </Card>
          )}

          {/* Modal camera scanner inventario */}
          {scanning2 && (
            <BarcodeScanner
              onCode={code => { setScanning2(false); setScanBarcode(code); barcodeInputRef.current?.focus() }}
              onError={msg => { setScanning2(false); setScanError2(msg) }}
              onCancel={() => setScanning2(false)}
            />
          )}

          {/* Tabela de contagem */}
          <Card className="ui-estoque">
            <table className="ui-plain-table">
              <thead>
                <tr>
                  {['Produto', 'Categoria', 'Depósito', 'Esperado', 'Contado', 'Diferença'].map(h => <th key={h}>{h}</th>)}
                </tr>
              </thead>
              <tbody>
                {filteredItems.map(item => (
                  <tr key={item.id} style={{ background: item.counted_qty !== null && item.difference !== 0 ? 'var(--empty-dim)' : 'transparent' }}>
                    <td style={{ padding: '10px 14px', fontSize: '13px', fontWeight: '500', color: 'var(--text-1)' }}>{item.product.name}</td>
                    <td style={{ padding: '10px 14px', fontSize: '12px', color: 'var(--text-3)' }}>{item.product.category || '—'}</td>
                    <td style={{ padding: '10px 14px', fontSize: '12px', color: 'var(--text-2)' }}>{item.location.name}</td>
                    <td style={{ padding: '10px 14px', fontSize: '14px', fontWeight: '600', color: 'var(--text-2)', fontFamily: 'var(--font-mono)' }}>{item.expected_qty}</td>
                    <td style={{ padding: '10px 14px' }}>
                      {selected.status === 'open' ? (
                        <input
                          type="number" min="0"
                          defaultValue={item.counted_qty ?? ''}
                          onBlur={e => {
                            const v = parseInt(e.target.value)
                            if (!isNaN(v) && v >= 0) updateCount(item.id, v)
                          }}
                          style={{ width: '70px', padding: '4px 8px', borderRadius: '6px', border: '1px solid var(--border)', background: 'var(--bg-3)', color: 'var(--text-1)', fontSize: '13px', fontFamily: 'var(--font-mono)' }}
                        />
                      ) : (
                        <span style={{ fontSize: '14px', fontWeight: '600', fontFamily: 'var(--font-mono)', color: 'var(--text-1)' }}>{item.counted_qty ?? '—'}</span>
                      )}
                    </td>
                    <td style={{ padding: '10px 14px', fontSize: '14px', fontWeight: '700', fontFamily: 'var(--font-mono)',
                      color: item.counted_qty === null ? 'var(--text-3)' : item.difference === 0 ? 'var(--ok)' : item.difference > 0 ? 'var(--ok)' : 'var(--empty)' }}>
                      {item.counted_qty === null ? '—' : item.difference === 0 ? <Icon name="success" /> : `${item.difference > 0 ? '+' : ''}${item.difference}`}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            {filteredItems.length === 0 && (
              <div style={{ padding: '40px', textAlign: 'center', color: 'var(--text-3)', fontSize: '13px' }}>
                Nenhum item encontrado.
              </div>
            )}
          </Card>
        </div>
      )}
    </div>
  )
}
