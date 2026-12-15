// Agrega o gasto por fornecedor a partir das entradas de estoque (stock_movements, type = 'in').
// Identidade: CNPJ/CPF quando existe (dado vindo da NF-e); senão o nome normalizado
// (sem acento, caixa, espaços repetidos ou nas pontas), para juntar "Koch" e "Koch ".

export type EntradaFornecedor = {
  supplier: string | null
  supplier_cnpj: string | null
  nfe_key: string | null
  quantity: number
  unit_cost: number | string | null
}

export type GrupoFornecedor = {
  chave: string
  nome: string
  cnpj: string | null
  /** true = identificado por CNPJ (pós-NF-e); false = só pelo nome (histórico manual) */
  comCnpj: boolean
  total: number
  notas: number
  lancamentos: number
  /** linhas sem valor unitário: contam como lançamento mas não somam no total */
  semCusto: number
}

export function normalizarNome(nome: string): string {
  return nome.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/\s+/g, ' ').trim()
}

export function formatarCnpj(d: string): string {
  if (d.length === 14) return d.replace(/^(\d{2})(\d{3})(\d{3})(\d{4})(\d{2})$/, '$1.$2.$3/$4-$5')
  if (d.length === 11) return d.replace(/^(\d{3})(\d{3})(\d{3})(\d{2})$/, '$1.$2.$3-$4')
  return d
}

export function agruparPorFornecedor(linhas: EntradaFornecedor[]): GrupoFornecedor[] {
  const mapa = new Map<string, GrupoFornecedor & { _keys: Set<string>; _nomes: Map<string, number> }>()

  for (const l of linhas) {
    const nomeBruto = (l.supplier || '').replace(/\s+/g, ' ').trim()
    const cnpj = (l.supplier_cnpj || '').replace(/\D/g, '') || null
    if (!nomeBruto && !cnpj) continue
    const chave = cnpj ? `cnpj:${cnpj}` : `nome:${normalizarNome(nomeBruto)}`

    let g = mapa.get(chave)
    if (!g) {
      g = { chave, nome: nomeBruto, cnpj, comCnpj: !!cnpj, total: 0, notas: 0, lancamentos: 0, semCusto: 0, _keys: new Set(), _nomes: new Map() }
      mapa.set(chave, g)
    }
    if (nomeBruto) g._nomes.set(nomeBruto, (g._nomes.get(nomeBruto) || 0) + 1)

    const custo = l.unit_cost === null || l.unit_cost === undefined || l.unit_cost === '' ? null : Number(l.unit_cost)
    if (custo === null || Number.isNaN(custo)) g.semCusto++
    else g.total += (Number(l.quantity) || 0) * custo

    if (l.nfe_key) g._keys.add(l.nfe_key)
    else g.lancamentos++
  }

  return [...mapa.values()].map(({ _keys, _nomes, ...g }) => {
    // nome de exibição: a grafia mais usada
    const nome = [..._nomes.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] || (g.cnpj ? formatarCnpj(g.cnpj) : '—')
    return { ...g, nome, notas: _keys.size, total: Math.round(g.total * 100) / 100 }
  }).sort((a, b) => b.total - a.total || a.nome.localeCompare(b.nome, 'pt-BR'))
}
