'use client'
import Card from '@/components/ui/Card'
import Button from '@/components/ui/Button'
import Icon from '@/components/ui/Icon'
import { createClient } from '@/lib/supabase/client'
import { BUCKET_NFE, abrirAnexo } from '@/lib/anexos-evento'
import { PATRIMONIO_TIPOS } from '@/lib/patrimonio/form'
import type { useFormBem } from '@/hooks/patrimonio/useFormBem'
import type { Opcao } from '@/lib/patrimonio/tipos'

type Props = { f: ReturnType<typeof useFormBem>; locations: Opcao[]; ministries: Opcao[] }

// Modal de cadastro/edição — overlay flutuante, aparece sobre a lista ou a ficha
export default function FormBemModal({ f, locations, ministries }: Props) {
  const { form, setForm, editItem, saving, uploading, formError, setFormError } = f
  return (
    <div className="ui-overlay">
    <Card className="ui-modal" style={{ maxWidth: '760px' }}>
      <div className="ui-modal-head"><h3 className="ui-section-title" style={{ margin: 0 }}>{editItem ? 'Editar bem' : 'Novo bem'}</h3></div>
      <div className="ui-modal-body">
      {/* Campos essenciais */}
      <div className="ui-form-grid">
        <div style={{ gridColumn: '1 / -1' }}>
          <label className="ui-label">Nome *</label>
          <input value={form.name} onChange={e => setForm(x => ({ ...x, name: e.target.value }))} placeholder="Ex: Projetor Epson, Mesa de Som..."/>
        </div>
        <div>
          <label className="ui-label">Categoria (tipo do bem)</label>
          <select value={form.category} onChange={e => setForm(x => ({ ...x, category: e.target.value }))}>
            <option value="">Selecione...</option>
            {PATRIMONIO_TIPOS.map(t => <option key={t} value={t}>{t}</option>)}
          </select>
        </div>
        <div><label className="ui-label">Quantidade</label><input type="number" min="1" value={form.quantity} onChange={e => setForm(x => ({ ...x, quantity: e.target.value }))}/></div>
        <div>
          <label className="ui-label">Localização</label>
          <select value={form.location_id} onChange={e => setForm(x => ({ ...x, location_id: e.target.value }))}>
            <option value="">Selecione...</option>
            {locations.map(l => <option key={l.id} value={l.id}>{l.name}</option>)}
          </select>
        </div>
        <div>
          <label className="ui-label">Ministério responsável</label>
          <select value={form.ministry_id} onChange={e => setForm(x => ({ ...x, ministry_id: e.target.value }))}>
            <option value="">Selecione...</option>
            {ministries.map(m => <option key={m.id} value={m.id}>{m.name}</option>)}
          </select>
        </div>
      </div>
      {/* Campos avançados — colapsável */}
      <details open={!editItem || !!(form.serial_number || form.barcode || form.acquisition_date || form.acquisition_value || form.physical_location || form.supplier || form.nfe_key || form.nfe_file_path || form.notes)}>
        <summary className="ui-btn ui-btn-secondary ui-btn-sm" style={{ listStyle: 'none' }}>
          <span className="ui-chevron" style={{ display: 'inline-flex' }}><Icon name="chevron" size={14} /></span>Mais detalhes
        </summary>
        <div className="ui-form-grid" style={{ marginTop: 'var(--space-3)' }}>
          <div><label className="ui-label">Nº de série</label><input value={form.serial_number} onChange={e => setForm(x => ({ ...x, serial_number: e.target.value }))}/></div>
          <div><label className="ui-label">Código de barras</label><input value={form.barcode} onChange={e => setForm(x => ({ ...x, barcode: e.target.value }))}/></div>
          <div><label className="ui-label">Data de aquisição</label><input type="date" value={form.acquisition_date} onChange={e => setForm(x => ({ ...x, acquisition_date: e.target.value }))}/></div>
          <div><label className="ui-label">Valor de aquisição (R$)</label><input type="number" step="0.01" value={form.acquisition_value} onChange={e => setForm(x => ({ ...x, acquisition_value: e.target.value }))}/></div>
          <div><label className="ui-label">Vida útil (anos)</label><input type="number" value={form.useful_life_years} onChange={e => setForm(x => ({ ...x, useful_life_years: e.target.value }))}/></div>
          <div><label className="ui-label">Depreciação anual (%)</label><input type="number" step="0.1" value={form.depreciation_rate} onChange={e => setForm(x => ({ ...x, depreciation_rate: e.target.value }))}/></div>
          <div><label className="ui-label">Localização física</label><input value={form.physical_location} onChange={e => setForm(x => ({ ...x, physical_location: e.target.value }))} placeholder="Ex: Sala de som, Auditório..."/></div>
          <div><label className="ui-label">Fornecedor</label><input value={form.supplier} onChange={e => setForm(x => ({ ...x, supplier: e.target.value }))} placeholder="Onde foi adquirido"/></div>
          <div><label className="ui-label">Chave da NF-e</label><input value={form.nfe_key} onChange={e => setForm(x => ({ ...x, nfe_key: e.target.value.replace(/\D/g, '').slice(0,44) }))} placeholder="44 dígitos" style={{ fontFamily:'var(--font-mono)', fontSize:'12px' }}/></div>
          <div style={{ gridColumn: '1 / -1' }}>
            <label className="ui-label">Foto / arquivo da nota fiscal</label>
            <div style={{ display:'flex', gap:'8px', alignItems:'center', flexWrap:'wrap' }}>
              <input type="file" accept="image/*,.pdf,.xml" onChange={f.handleUploadNfe} style={{ fontSize:'12px' }}/>
              {uploading && <span style={{ fontSize:'12px', color:'var(--text-3)' }}>Enviando...</span>}
              {form.nfe_file_path && (
                <>
                  <a href="#" onClick={e => { e.preventDefault(); abrirAnexo(createClient(), form.nfe_file_path, BUCKET_NFE).then(err => err && setFormError(err)) }} className="ui-btn ui-btn-secondary ui-btn-sm"><Icon name="file" size={14} />Ver arquivo</a>
                  <Button size="sm" variant="danger" icon="delete" onClick={f.removerArquivoNota}>Remover arquivo</Button>
                </>
              )}
            </div>
          </div>
          <div style={{ gridColumn: '1 / -1' }}><label className="ui-label">Observações</label><input value={form.notes} onChange={e => setForm(x => ({ ...x, notes: e.target.value }))}/></div>
        </div>
      </details>
      </div>
      <div className="ui-modal-foot">
        {formError && <div className="ui-alert ui-alert-danger" role="alert"><Icon name="error" />{formError}</div>}
        <div className="ui-actions">
          <Button onClick={f.closeForm} disabled={saving}>Cancelar</Button>
          <Button variant="primary" onClick={f.handleSave} disabled={saving}>{saving ? 'Salvando...' : editItem ? 'Atualizar' : 'Cadastrar'}</Button>
        </div>
      </div>
    </Card>
    </div>
  )
}
