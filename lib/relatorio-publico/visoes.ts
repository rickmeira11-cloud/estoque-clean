// O que a pagina publica sabe montar a partir dos agregados: fontes, dimensoes (agrupar por), medidas, KPIs e periodos.
// Funcoes puras: recebem o JSON devolvido pela rota e devolvem linhas prontas para grafico ou tabela. Nada aqui chama a rede.
import type { Relatorio } from './filtros'

export type Linha = { nome: string } & Record<string, string | number | null>
export type Visual = 'barras' | 'linha' | 'tabela'
export type Medida = { key: string; label: string }
// `padrao`: medidas mostradas de inicio. Medidas de ordem de grandeza diferente (produtos x unidades) ficam fora do mesmo grafico.
export type Dimensao = { key: string; label: string; medidas: Medida[]; padrao: string[]; visualPadrao: Visual }
export type Fonte = { rotulo: string; dimensoes: Dimensao[] }

const m = (key: string, label: string): Medida => ({ key, label })

export const FONTES: Record<Relatorio, Fonte> = {
  estoque_saldo: { rotulo: 'Estoque: saldo', dimensoes: [
    { key: 'deposito', label: 'Depósito', medidas: [m('unidades', 'Unidades'), m('produtos', 'Produtos')], padrao: ['unidades'], visualPadrao: 'barras' },
    { key: 'categoria', label: 'Categoria', medidas: [m('unidades', 'Unidades'), m('produtos', 'Produtos')], padrao: ['unidades'], visualPadrao: 'barras' },
  ] },
  estoque_movimentacoes: { rotulo: 'Estoque: movimentações', dimensoes: [
    { key: 'dia', label: 'Dia', medidas: [m('entradas', 'Entradas'), m('saidas', 'Saídas')], padrao: ['entradas', 'saidas'], visualPadrao: 'linha' },
    { key: 'deposito', label: 'Depósito', medidas: [m('entradas', 'Entradas'), m('saidas', 'Saídas')], padrao: ['entradas', 'saidas'], visualPadrao: 'barras' },
    { key: 'tipo', label: 'Tipo de movimento', medidas: [m('quantidade', 'Quantidade'), m('movimentos', 'Movimentos')], padrao: ['quantidade'], visualPadrao: 'barras' },
  ] },
  patrimonio_resumo: { rotulo: 'Patrimônio', dimensoes: [
    { key: 'categoria', label: 'Categoria', medidas: [m('unidades', 'Unidades'), m('registros', 'Registros')], padrao: ['unidades'], visualPadrao: 'barras' },
    { key: 'situacao', label: 'Situação', medidas: [m('unidades', 'Unidades'), m('registros', 'Registros')], padrao: ['unidades'], visualPadrao: 'barras' },
  ] },
  igreja_membros: { rotulo: 'Igreja: membros', dimensoes: [
    { key: 'faixa', label: 'Faixa etária', medidas: [m('valor', 'Membros')], padrao: ['valor'], visualPadrao: 'barras' },
    { key: 'bairro', label: 'Bairro', medidas: [m('valor', 'Membros')], padrao: ['valor'], visualPadrao: 'barras' },
    { key: 'cobertura', label: 'Ministério e 2ou+', medidas: [m('valor', 'Membros')], padrao: ['valor'], visualPadrao: 'barras' },
    { key: 'comunicacao', label: 'Aceita comunicação', medidas: [m('valor', 'Membros')], padrao: ['valor'], visualPadrao: 'barras' },
    { key: 'crescimento', label: 'Novos por mês', medidas: [m('novos', 'Novos membros')], padrao: ['novos'], visualPadrao: 'linha' },
  ] },
  igreja_ministerios: { rotulo: 'Igreja: ministérios', dimensoes: [
    { key: 'ministerio', label: 'Ministério', medidas: [m('valor', 'Membros')], padrao: ['valor'], visualPadrao: 'barras' },
  ] },
  igreja_grupos: { rotulo: 'Igreja: 2ou+', dimensoes: [
    { key: 'grupo', label: '2ou+', medidas: [m('valor', 'Membros')], padrao: ['valor'], visualPadrao: 'barras' },
  ] },
  igreja_eventos: { rotulo: 'Igreja: eventos', dimensoes: [
    { key: 'tipo', label: 'Tipo de evento', medidas: [m('valor', 'Eventos')], padrao: ['valor'], visualPadrao: 'barras' },
  ] },
  presenca_cultos: { rotulo: 'Presença nos cultos', dimensoes: [
    { key: 'culto', label: 'Culto', medidas: [m('adultos', 'Adultos'), m('criancas', 'Crianças'), m('total', 'Total (congregação)'), m('servindo', 'Servindo')], padrao: ['adultos', 'criancas'], visualPadrao: 'linha' },
  ] },
}

const TIPOS: Record<string, string> = { in: 'Entradas', out: 'Saídas', transfer: 'Transferências', adjustment: 'Ajustes' }
const SITUACOES: Record<string, string> = { ativo: 'Ativo', em_manutencao: 'Em manutenção', emprestado: 'Emprestado', baixado: 'Baixado' }

type Obj = Record<string, unknown>
const objeto = (v: unknown): Obj => (typeof v === 'object' && v !== null && !Array.isArray(v) ? (v as Obj) : {})
const lista = (v: unknown): Obj[] => (Array.isArray(v) ? v.map(objeto) : [])
const numero = (v: unknown): number => (typeof v === 'number' && Number.isFinite(v) ? v : 0)
const numeroOuNulo = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) ? v : null)
const texto = (v: unknown, padrao = '—'): string => (typeof v === 'string' && v ? v : padrao)
const diaMes = (d: unknown): string => (typeof d === 'string' && d.length >= 10 ? `${d.slice(8, 10)}/${d.slice(5, 7)}` : '—')

export function formatarNumero(n: number | null): string {
  if (n === null) return '—'
  return n.toLocaleString('pt-BR', { maximumFractionDigits: 1 })
}

// Listas {nome, valor} dos relatorios da Igreja (o banco ja somou as categorias pequenas em "Outros")
const nomeValor = (v: unknown): Linha[] => lista(v).map(x => ({ nome: texto(x.nome), valor: numero(x.valor) }))
const mesCurto = (mes: unknown): string => (typeof mes === 'string' && mes.length >= 7 ? `${mes.slice(5, 7)}/${mes.slice(2, 4)}` : '—')

/** Linhas de uma dimensao: `nome` + uma coluna por medida. Chave desconhecida ou dado ausente devolve lista vazia. */
export function linhasDa(fonte: Relatorio, dimensao: string, dados: unknown): Linha[] {
  const d = objeto(dados)
  if (fonte === 'estoque_saldo' && (dimensao === 'deposito' || dimensao === 'categoria')) {
    return lista(d[dimensao === 'deposito' ? 'por_deposito' : 'por_categoria']).map(x => ({ nome: texto(x[dimensao]), unidades: numero(x.unidades), produtos: numero(x.produtos) }))
  }
  if (fonte === 'estoque_movimentacoes') {
    if (dimensao === 'dia') return lista(d.por_dia).map(x => ({ nome: diaMes(x.dia), entradas: numero(x.entradas), saidas: numero(x.saidas) }))
    if (dimensao === 'deposito') return lista(d.por_deposito).map(x => ({ nome: texto(x.deposito), entradas: numero(x.entradas), saidas: numero(x.saidas) }))
    if (dimensao === 'tipo') return lista(d.por_tipo).map(x => ({ nome: TIPOS[texto(x.tipo, '')] ?? texto(x.tipo), quantidade: numero(x.quantidade), movimentos: numero(x.movimentos) }))
  }
  if (fonte === 'patrimonio_resumo' && (dimensao === 'categoria' || dimensao === 'situacao')) {
    return lista(d[dimensao === 'categoria' ? 'por_categoria' : 'por_situacao']).map(x => ({
      nome: dimensao === 'situacao' ? (SITUACOES[texto(x.situacao, '')] ?? texto(x.situacao)) : texto(x.categoria),
      unidades: numero(x.unidades), registros: numero(x.registros),
    }))
  }
  if (fonte === 'igreja_membros') {
    if (dimensao === 'faixa') return nomeValor(d.por_faixa_etaria)
    if (dimensao === 'bairro') return nomeValor(d.por_bairro)
    if (dimensao === 'cobertura') return nomeValor(d.cobertura)
    if (dimensao === 'comunicacao') return nomeValor(d.comunicacao)
    if (dimensao === 'crescimento') return lista(d.crescimento).map(x => ({ nome: mesCurto(x.mes), novos: numero(x.novos) }))
  }
  if (fonte === 'igreja_ministerios' && dimensao === 'ministerio') return nomeValor(d.por_ministerio)
  if (fonte === 'igreja_grupos' && dimensao === 'grupo') return nomeValor(d.por_grupo)
  if (fonte === 'igreja_eventos' && dimensao === 'tipo') return nomeValor(d.por_tipo)
  if (fonte === 'presenca_cultos' && dimensao === 'culto') {
    return lista(d.cultos).map(x => ({
      nome: `${diaMes(x.dia)}${typeof x.turno === 'string' && x.turno ? ' ' + x.turno : ''}`,
      adultos: numero(x.adultos), criancas: numero(x.criancas), total: numero(x.total), servindo: numeroOuNulo(x.servindo),
    }))
  }
  return []
}

export type Kpi = { rotulo: string; valor: string }

export function kpisDe(fonte: Relatorio, dados: unknown): Kpi[] {
  const d = objeto(dados)
  const t = objeto(d.totais), r = objeto(d.resumo)
  const soma = (chave: string) => lista(d.por_dia).reduce((s, x) => s + numero(x[chave]), 0)
  switch (fonte) {
    case 'estoque_saldo': return [
      { rotulo: 'Produtos', valor: formatarNumero(numero(t.produtos)) }, { rotulo: 'Unidades', valor: formatarNumero(numero(t.unidades)) },
      { rotulo: 'Em nível crítico', valor: formatarNumero(numero(t.criticos)) }, { rotulo: 'Zerados', valor: formatarNumero(numero(t.zerados)) }]
    case 'estoque_movimentacoes': return [
      { rotulo: 'Entradas', valor: formatarNumero(soma('entradas')) }, { rotulo: 'Saídas', valor: formatarNumero(soma('saidas')) }]
    case 'patrimonio_resumo': return [
      { rotulo: 'Bens cadastrados', valor: formatarNumero(numero(t.registros)) }, { rotulo: 'Unidades', valor: formatarNumero(numero(t.unidades)) }]
    case 'igreja_membros': return [
      { rotulo: 'Membros ativos', valor: formatarNumero(numero(t.ativos)) }, { rotulo: 'Inativos', valor: formatarNumero(numero(t.inativos)) },
      { rotulo: 'Sem ministério', valor: formatarNumero(numero(t.sem_ministerio)) }, { rotulo: 'Sem 2ou+', valor: formatarNumero(numero(t.sem_grupo)) }]
    case 'igreja_ministerios': return [
      { rotulo: 'Ministérios ativos', valor: formatarNumero(numero(t.ativos)) }, { rotulo: 'Sem líder', valor: formatarNumero(numero(t.sem_lider)) },
      { rotulo: 'Sem nenhum membro', valor: formatarNumero(numero(t.vazios)) }, { rotulo: 'Membros servindo', valor: formatarNumero(numero(t.membros_servindo)) }]
    case 'igreja_grupos': return [
      { rotulo: '2ou+ ativos', valor: formatarNumero(numero(t.ativos)) }, { rotulo: 'Membros em 2ou+', valor: formatarNumero(numero(t.membros_em_grupos)) },
      { rotulo: 'Sem líder', valor: formatarNumero(numero(t.sem_lider)) }, { rotulo: 'Potencial de liderança', valor: formatarNumero(numero(t.potencial_lideranca)) }]
    case 'igreja_eventos': return [
      { rotulo: 'Eventos no período', valor: formatarNumero(numero(t.eventos)) }, { rotulo: 'Batizados no período', valor: formatarNumero(numeroOuNulo(t.batizados)) }]
    case 'presenca_cultos': return [
      { rotulo: 'Cultos', valor: formatarNumero(numero(r.cultos)) }, { rotulo: 'Média de adultos', valor: formatarNumero(numero(r.media_adultos)) },
      { rotulo: 'Média de crianças', valor: formatarNumero(numero(r.media_criancas)) }, { rotulo: 'Média servindo', valor: formatarNumero(numeroOuNulo(r.media_servindo)) }]
  }
}

export type OpcaoPeriodo = 'mes' | '30' | '90' | 'ano'
export const OPCOES_PERIODO: { id: OpcaoPeriodo; rotulo: string }[] = [
  { id: 'mes', rotulo: 'Este mês' }, { id: '30', rotulo: 'Últimos 30 dias' }, { id: '90', rotulo: 'Últimos 90 dias' }, { id: 'ano', rotulo: 'Este ano' },
]

const paraTexto = (t: number) => new Date(t).toISOString().slice(0, 10)
const paraTempo = (dia: string) => Date.parse(dia.slice(0, 10) + 'T00:00:00Z')

/** `hoje` e AAAA-MM-DD (em Sao Paulo, vindo de quem chama). Sempre dentro do limite de 366 dias da rota. */
export function periodoDe(opcao: OpcaoPeriodo, hoje: string): { inicio: string; fim: string } {
  const t = paraTempo(hoje)
  if (opcao === 'mes') return { inicio: hoje.slice(0, 8) + '01', fim: hoje }
  if (opcao === 'ano') return { inicio: hoje.slice(0, 5) + '01-01', fim: hoje }
  return { inicio: paraTexto(t - (Number(opcao) - 1) * 86_400_000), fim: hoje }
}

export type Visao = { id: string; fonte: Relatorio; dimensao: string; medidas: string[]; visual: Visual }

/** Visao valida: fonte, dimensao e medidas existem no catalogo. Usada para recusar estado inconsistente do construtor. */
export function visaoValida(v: Omit<Visao, 'id'>): boolean {
  const dim = FONTES[v.fonte]?.dimensoes.find(x => x.key === v.dimensao)
  return !!dim && v.medidas.length > 0 && v.medidas.every(k => dim.medidas.some(x => x.key === k)) && ['barras', 'linha', 'tabela'].includes(v.visual)
}
