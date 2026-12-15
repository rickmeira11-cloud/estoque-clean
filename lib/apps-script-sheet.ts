// Leitura da planilha de membros por um Google Apps Script publicado como "app da Web".
// O script (docs/apps-script/members-csv.gs) só devolve o CSV quando recebe o token certo.
// O token vai em variável separada da URL para a URL não virar segredo e o token não cair em logs de configuração.

export class AppsScriptError extends Error {
  status: number
  constructor(message: string, status = 502) { super(message); this.status = status }
}

export type AppsScriptConfig = { url: string; token: string }

export function appsScriptConfigFromEnv(env: Record<string, string | undefined> = process.env): AppsScriptConfig | null {
  const url = env.MEMBERS_SHEET_APPS_SCRIPT_URL?.trim()
  const token = env.MEMBERS_SHEET_APPS_SCRIPT_TOKEN?.trim()
  return url && token ? { url, token } : null
}

/** Baixa o CSV. O Apps Script não consegue responder 403 de verdade: recusa com HTTP 200 e um corpo "forbidden". */
export async function fetchAppsScriptCsv(cfg: AppsScriptConfig): Promise<string> {
  let u: URL
  try { u = new URL(cfg.url) } catch { throw new AppsScriptError('MEMBERS_SHEET_APPS_SCRIPT_URL não é uma URL válida.', 500) }
  if (u.protocol !== 'https:' || u.hostname !== 'script.google.com') {
    throw new AppsScriptError('MEMBERS_SHEET_APPS_SCRIPT_URL deve ser a URL /exec de script.google.com.', 500)
  }
  u.searchParams.set('token', cfg.token)

  const res = await fetch(u, { cache: 'no-store', redirect: 'follow' }) // /exec responde 302 para script.googleusercontent.com
  if (!res.ok) throw new AppsScriptError(`Falha ao ler a planilha pelo Apps Script (HTTP ${res.status}).`)
  const type = res.headers.get('content-type') || ''
  const text = (await res.text()).replace(/^﻿/, '')

  if (type.includes('text/html')) {
    // Página de login ou de erro do Google: implantação sem acesso "Qualquer pessoa", URL errada ou script com erro
    throw new AppsScriptError('O Apps Script devolveu uma página em vez do CSV. Confira a URL /exec e se o acesso da implantação é "Qualquer pessoa".')
  }
  if (text.trim() === 'forbidden') {
    throw new AppsScriptError('O Apps Script recusou o token (MEMBERS_SHEET_APPS_SCRIPT_TOKEN diferente do salvo no script).', 403)
  }
  if (text.trim() === 'error') {
    throw new AppsScriptError('O Apps Script não conseguiu ler a aba (confira o nome da aba nas propriedades do script).')
  }
  if (!text.trim()) throw new AppsScriptError('O Apps Script devolveu uma planilha vazia.')
  return text
}
