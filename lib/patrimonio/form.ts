// Formulário de cadastro/edição de bem: valores iniciais e conversão para o que vai ao banco.
import { parseTaxaDepreciacao } from '@/lib/patrimonio-planilha'
import type { Patrimonio } from './tipos'

// Tipos fixos do bem (campo category) — gerenciado só manualmente pelo dropdown
export const PATRIMONIO_TIPOS = [
  'Áudio', 'Vídeo', 'Iluminação', 'Informática', 'Climatização',
  'Instrumento Musical', 'Mobiliário', 'Eletrodoméstico', 'Estrutura', 'Outros',
]

export const FORM_VAZIO = {
  name: '', description: '', category: '', serial_number: '', barcode: '',
  acquisition_date: '', acquisition_value: '', useful_life_years: '5', depreciation_rate: '20',
  location_id: '', physical_location: '', ministry_id: '', notes: '', supplier: '', quantity: '1', nfe_key: '', nfe_file_path: '',
}
export type FormBem = typeof FORM_VAZIO

export function formDoBem(p: Patrimonio): FormBem {
  return {
    name: p.name, description: p.description || '', category: p.category || '',
    serial_number: p.serial_number || '', barcode: p.barcode || '',
    acquisition_date: p.acquisition_date || '', acquisition_value: p.acquisition_value ? String(p.acquisition_value) : '',
    useful_life_years: String(p.useful_life_years), depreciation_rate: String(p.depreciation_rate),
    location_id: p.location_id || '', physical_location: p.physical_location || '',
    ministry_id: p.ministry_id || '', notes: p.notes || '', supplier: p.supplier || '', quantity: String(p.quantity || 1), nfe_key: p.nfe_key || '', nfe_file_path: p.nfe_file_path || '',
  }
}

export function payloadDoForm(form: FormBem, churchId: string) {
  return {
    church_id:         churchId,
    name:              form.name.trim(),
    description:       form.description || null,
    category:          form.category || null,
    serial_number:     form.serial_number || null,
    barcode:           form.barcode || null,
    acquisition_date:  form.acquisition_date || null,
    acquisition_value: form.acquisition_value ? parseFloat(form.acquisition_value) : null,
    useful_life_years: parseInt(form.useful_life_years) || 5,
    depreciation_rate: parseTaxaDepreciacao(form.depreciation_rate),
    location_id:       form.location_id || null,
    physical_location: form.physical_location || null,
    ministry_id:       form.ministry_id || null,
    notes:             form.notes || null,
    supplier:          form.supplier || null,
    quantity:          parseInt(form.quantity) || 1,
    nfe_key:           form.nfe_key || null,
    nfe_file_path:     form.nfe_file_path || null,
  }
}
