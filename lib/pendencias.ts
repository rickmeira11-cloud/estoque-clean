// Central de pendências: tipos, grupos, faixas e funções puras de apoio à tela e ao contador do menu.
// As REGRAS (o que é pendência) ficam no banco (pendencias_resumo / pendencias_itens); aqui só apresentação.

export type Faixa = 'vencido' | 'hoje' | 'prox7' | 'sem_prazo'

// Ordem de exibição
export const FAIXAS: { id: Faixa; label: string }[] = [
  { id: 'vencido', label: 'Vencido' },
  { id: 'hoje', label: 'Hoje' },
  { id: 'prox7', label: 'Próximos 7 dias' },
  { id: 'sem_prazo', label: 'Sem prazo' },
]

export type ResumoRow = {
  tipo: string; grupo: string
  qtd_vencido: number; qtd_hoje: number; qtd_7d: number; qtd_sem_prazo: number; qtd: number
}

export type PendenciaItem = {
  tipo: string; grupo: string; faixa: Faixa
  titulo: string; detalhe: string | null; data: string | null; ref_id: string | null
}

export const GRUPOS = [
  { id: 'estoque', label: 'Estoque' },
  { id: 'patrimonio', label: 'Patrimônio' },
  { id: 'igreja', label: 'Igreja' },
  { id: 'sistema', label: 'Sistema' },
  { id: 'acessos', label: 'Acessos' },
] as const

// Avisos de grupos cujos dados não são da igreja ativa
export const AVISO_GRUPO: Record<string, string> = {
  sistema: 'Estas informações são globais, do sistema inteiro: não são da igreja ativa. As sincronizações são compartilhadas por todas as igrejas.',
  acessos: 'Cadastros aguardando aprovação ainda não pertencem a nenhuma igreja: os administradores de todas as igrejas veem os mesmos.',
}

// Para onde cada tipo leva (a tela que resolve)
export const TIPOS: Record<string, { label: string; href: string }> = {
  estoque_zerado: { label: 'Estoque zerado', href: '/estoque' },
  estoque_baixo: { label: 'Estoque baixo', href: '/estoque' },
  validade: { label: 'Validade', href: '/estoque' },
  estoque_parado: { label: 'Estoque sem movimentação', href: '/movimentacoes' },
  pat_manutencao: { label: 'Manutenção de bens', href: '/patrimonio' },
  pat_devolucao: { label: 'Devolução de empréstimos', href: '/patrimonio' },
  pat_proposta: { label: 'Propostas da planilha', href: '/patrimonio' },
  pat_sem_nf: { label: 'Sem nota fiscal', href: '/patrimonio' },
  pat_sem_valor: { label: 'Sem valor de aquisição', href: '/patrimonio' },
  pat_sem_local: { label: 'Sem local', href: '/patrimonio' },
  min_sem_lider: { label: 'Ministérios sem líder', href: '/ministerios' },
  grupo_sem_lider: { label: '2ou+ sem líder', href: '/admin/grupos' },
  membro_sem_vinculo: { label: 'Membros sem ministério e sem 2ou+', href: '/relatorios?area=igreja' },
  culto_sem_presenca: { label: 'Cultos sem presença', href: '/admin/eventos' },
  presenca_hoje: { label: 'Presença de hoje pendente', href: '/admin/eventos' },
  integracao: { label: 'Integrações', href: '/dashboard' },
  cadastro_pendente: { label: 'Cadastros aguardando aprovação', href: '/admin/usuarios' },
}

// Quem enxerga a central (a função do banco também checa: viewer recebe vazio)
export function papelVePendencias(role: string | null | undefined): boolean {
  return role === 'admin' || role === 'super_admin' || role === 'operator'
}

// Número do menu: só Vencido + Hoje
export function contarMenu(rows: ResumoRow[] | null | undefined): number {
  return (rows || []).reduce((t, r) => t + (Number(r.qtd_vencido) || 0) + (Number(r.qtd_hoje) || 0), 0)
}

export type GrupoResumo = {
  id: string; label: string
  qtd: number; vencido: number; hoje: number; prox7: number; semPrazo: number
  tipos: ResumoRow[]
}

// Só os grupos que a função devolveu (e conhecidos), na ordem fixa
export function montarGrupos(rows: ResumoRow[] | null | undefined): GrupoResumo[] {
  const list = rows || []
  return GRUPOS.map(g => {
    const tipos = list.filter(r => r.grupo === g.id && TIPOS[r.tipo])
    return {
      id: g.id, label: g.label, tipos,
      qtd: tipos.reduce((t, r) => t + Number(r.qtd), 0),
      vencido: tipos.reduce((t, r) => t + Number(r.qtd_vencido), 0),
      hoje: tipos.reduce((t, r) => t + Number(r.qtd_hoje), 0),
      prox7: tipos.reduce((t, r) => t + Number(r.qtd_7d), 0),
      semPrazo: tipos.reduce((t, r) => t + Number(r.qtd_sem_prazo), 0),
    }
  }).filter(g => g.tipos.length > 0)
}

// Itens agrupados nas faixas, na ordem de exibição (faixas vazias ficam de fora)
export function agruparPorFaixa(items: PendenciaItem[]): { faixa: Faixa; label: string; items: PendenciaItem[] }[] {
  return FAIXAS
    .map(f => ({ faixa: f.id, label: f.label, items: items.filter(i => i.faixa === f.id) }))
    .filter(f => f.items.length > 0)
}

// A função devolve no máximo isto por tipo
export const LIMITE_ITENS = 200

// Bens a regularizar: uma pendência por tipo. Mostra a contagem de cada uma e só lista os bens quando são poucos.
export const TIPOS_POR_PENDENCIA = ['pat_sem_nf', 'pat_sem_valor', 'pat_sem_local']
export const LIMITE_LISTA_POR_PENDENCIA = 20

export function ehPorPendencia(tipo: string): boolean {
  return TIPOS_POR_PENDENCIA.includes(tipo)
}

// Tipos cujos itens vale buscar ao abrir o grupo: os com pendência, menos as pendências por tipo grandes demais para listar
export function tiposParaCarregar(tipos: ResumoRow[]): ResumoRow[] {
  return tipos.filter(t => t.qtd > 0 && (!ehPorPendencia(t.tipo) || t.qtd <= LIMITE_LISTA_POR_PENDENCIA))
}

// Pendências por tipo que têm bens, na ordem fixa (nota, valor, local)
export function pendenciasDeBens(tipos: ResumoRow[]): ResumoRow[] {
  return TIPOS_POR_PENDENCIA.map(id => tipos.find(t => t.tipo === id)).filter((t): t is ResumoRow => !!t && t.qtd > 0)
}
