export const SENHA_MINIMA = 8

// Senha padrão já usada em várias contas: não pode ser escolhida de novo
const PROIBIDAS = ['123mudar']

// Retorna o problema da senha nova, ou null se for aceita
export function problemaSenha(senha: unknown): string | null {
  if (typeof senha !== 'string' || senha.length < SENHA_MINIMA) return 'A senha deve ter pelo menos ' + SENHA_MINIMA + ' caracteres'
  if (PROIBIDAS.some(p => senha.toLowerCase().includes(p))) return 'Essa senha é muito comum. Escolha outra'
  return null
}
