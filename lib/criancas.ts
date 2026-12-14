// Estimativa de crianças a partir do texto livre de members.children_info.
// Não é contagem exata.

const IDADE_ADULTA = 18

const normalize = (s: string) =>
  s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9\s]/g, ' ').replace(/\s+/g, ' ').trim()

// "-", ".", "não tenho", "ainda não temos", "nenhum", "sem filhos"...
const SEM_FILHOS = /^(|0|zero|na|n a|x|nenhum|nenhuma|nada|(ainda )?nao( (tenho|temos|possuo|possuimos))?( (filho|filhos|crianca|criancas))?( ainda)?|(nenhum|nenhuma|sem) (filho|filhos|crianca|criancas))$/

// A pessoa repetiu o próprio nome (inteiro ou parte) no campo de filhos
function isProprioNome(info: string, fullName: string): boolean {
  const partes = normalize(info).split(' ')
  const nome = normalize(fullName).split(' ')
  return partes[0] === nome[0] && partes.every(p => nome.includes(p))
}

export function estimateChildrenCount(info: string, fullName: string): number {
  const texto = normalize(info)
  if (SEM_FILHOS.test(texto)) return 0

  // "1 ano e 10 meses" é uma idade só
  const semMeses = texto.replace(/(\d+) ?anos? e \d+ ?mes(es)?/g, '$1 anos')
  const idades = [...semMeses.matchAll(/(\d+) ?(mes)?/g)]

  if (idades.length) {
    const criancas = idades.filter(([, n, meses]) => meses || Number(n) < IDADE_ADULTA).length
    // "gêmeos 2 anos": uma idade para duas crianças
    return /\bgeme[oa]s\b/.test(texto) ? Math.max(criancas, 2) : criancas
  }

  if (isProprioNome(info, fullName)) return 0

  // Sem idades: conta os nomes (observações entre parênteses não são nomes)
  const nomes = info.replace(/\([^)]*\)/g, '').split(/,|;|\/|\n|\s+e\s+/i).filter(p => normalize(p))
  return nomes.length
}
