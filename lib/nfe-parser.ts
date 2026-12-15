export type NFeItem = {
  cEAN: string
  xProd: string
  qCom: number
  vUnCom: number
  uCom: string
  cProd: string
  /** posição do item na nota (1, 2, 3…), usada para impedir importar o mesmo item duas vezes */
  nItem: number
  matched?: { id: string; name: string } | null
  selectedProductId?: string
  /** true quando o produto foi escolhido à mão na conferência */
  manual?: boolean
}

export type NFeData = {
  supplier: string
  cnpj: string
  nNF: string
  dhEmi: string
  /** chave de acesso (44 dígitos) */
  chave: string
  items: NFeItem[]
}

// Erro com mensagem pronta para mostrar ao usuário
export class NFeError extends Error {}

const tag = (parent: Document | Element, name: string): Element | undefined =>
  parent.getElementsByTagName(name)[0]
const text = (parent: Document | Element | undefined, name: string) =>
  (parent && tag(parent, name)?.textContent?.trim()) || ''

export function parseNFe(xmlText: string): NFeData {
  if (!xmlText.trim()) throw new NFeError('O arquivo está vazio.')

  const doc = new DOMParser().parseFromString(xmlText, 'application/xml')

  // O DOMParser não lança exceção: XML malformado vira um elemento <parsererror>
  const parseError = tag(doc, 'parsererror')
  if (parseError) {
    const detail = parseError.textContent || ''
    const pos = detail.match(/line (\d+) at column (\d+)/i) || detail.match(/Line Number (\d+), Column (\d+)/i)
    throw new NFeError(
      'XML malformado' + (pos ? ` (erro na linha ${pos[1]}, coluna ${pos[2]})` : '') +
      '. O arquivo pode estar incompleto, corrompido ou não ser um XML. Baixe o arquivo novamente e tente de novo.'
    )
  }

  const root = doc.documentElement.nodeName
  const inf = tag(doc, 'infNFe')
  if (!inf) {
    if (/evento/i.test(root)) throw new NFeError('Este é um XML de evento (cancelamento, carta de correção etc.), não a nota. Envie o XML da NF-e completa.')
    if (root === 'resNFe') throw new NFeError('Este XML é só o resumo da nota e não traz os itens. Baixe o XML completo da NF-e.')
    throw new NFeError(`Este XML não é uma NF-e (elemento principal: <${root}>, sem o bloco <infNFe>).`)
  }

  const emit = tag(inf, 'emit')
  const supplier = text(emit, 'xNome')
  const nNF = text(tag(inf, 'ide'), 'nNF')
  if (!supplier) throw new NFeError('Campo obrigatório ausente: nome do emitente (<emit><xNome>).')
  if (!nNF) throw new NFeError('Campo obrigatório ausente: número da nota (<ide><nNF>).')

  const chave = (inf.getAttribute('Id') || '').replace(/\D/g, '')
  if (chave.length !== 44) throw new NFeError('Não foi possível ler a chave de acesso da nota (atributo Id de <infNFe>). Sem ela não dá para impedir a importação em duplicidade.')

  const dets = Array.from(inf.getElementsByTagName('det'))
  if (dets.length === 0) throw new NFeError('A nota não tem nenhum item (bloco <det> ausente).')

  const problems: string[] = []
  const items: NFeItem[] = dets.map((det, i) => {
    const prod = tag(det, 'prod')
    const xProd = text(prod, 'xProd')
    const qCom = Number(text(prod, 'qCom'))
    const vUnCom = Number(text(prod, 'vUnCom') || NaN)
    const label = `Item ${i + 1}${xProd ? ` (${xProd})` : ''}`

    if (!prod) problems.push(`${label}: bloco <prod> ausente`)
    else {
      if (!xProd) problems.push(`${label}: descrição (<xProd>) ausente`)
      if (!(qCom > 0)) problems.push(`${label}: quantidade (<qCom>) ausente ou inválida`)
      if (!(vUnCom >= 0)) problems.push(`${label}: valor unitário (<vUnCom>) ausente ou inválido`)
    }

    return { cEAN: text(prod, 'cEAN'), xProd, qCom, vUnCom, uCom: text(prod, 'uCom'), cProd: text(prod, 'cProd'), nItem: i + 1 }
  })

  if (problems.length > 0) {
    const extra = problems.length > 5 ? ` … e mais ${problems.length - 5}` : ''
    throw new NFeError(`A nota tem dados faltando ou inválidos. ${problems.slice(0, 5).join('; ')}${extra}.`)
  }

  return {
    supplier,
    cnpj: text(emit, 'CNPJ') || text(emit, 'CPF'),
    nNF,
    dhEmi: text(tag(inf, 'ide'), 'dhEmi'),
    chave,
    items,
  }
}
