import { describe, it, expect, afterEach, vi } from 'vitest'
import { appsScriptConfigFromEnv, fetchAppsScriptCsv, AppsScriptError } from '@/lib/apps-script-sheet'

const U = 'https://script.google.com/macros/s/AKfy123/exec'
const cfg = { url: U, token: 'seg+redo&1' }
let last = ''
const resposta = (body: string, type = 'text/csv', status = 200) =>
  vi.stubGlobal('fetch', async (u: any) => { last = String(u); return new Response(body, { status, headers: { 'content-type': type } }) })

afterEach(() => vi.unstubAllGlobals())

describe('appsScriptConfigFromEnv', () => {
  it('exige URL e token', () => {
    expect(appsScriptConfigFromEnv({ MEMBERS_SHEET_APPS_SCRIPT_URL: U })).toBeNull()
    expect(appsScriptConfigFromEnv({ MEMBERS_SHEET_APPS_SCRIPT_TOKEN: 't' })).toBeNull()
  })
  it('apara espaços', () =>
    expect(appsScriptConfigFromEnv({ MEMBERS_SHEET_APPS_SCRIPT_URL: ` ${U} `, MEMBERS_SHEET_APPS_SCRIPT_TOKEN: ' t ' })).toEqual({ url: U, token: 't' }))
})

describe('fetchAppsScriptCsv', () => {
  it('devolve o CSV e manda o token codificado na query', async () => {
    resposta('Nome completo,Obs\r\nAna,"a, b"\r\n')
    expect(await fetchAppsScriptCsv(cfg)).toBe('Nome completo,Obs\r\nAna,"a, b"\r\n')
    expect(new URL(last).searchParams.get('token')).toBe('seg+redo&1')
  })
  it('remove o BOM', async () => { resposta('﻿A,B\r\n1,2'); expect(await fetchAppsScriptCsv(cfg)).toBe('A,B\r\n1,2') })

  const falha = async (re: RegExp) => {
    await expect(fetchAppsScriptCsv(cfg)).rejects.toSatisfy((e: any) => e instanceof AppsScriptError && re.test(e.message))
  }
  it('token errado (o script responde "forbidden" com 200)', async () => { resposta('forbidden', 'text/plain'); await falha(/recusou o token/) })
  it('página HTML (login ou implantação errada)', async () => { resposta('<html>login</html>', 'text/html; charset=utf-8'); await falha(/página/) })
  it('aba inexistente', async () => { resposta('error', 'text/plain'); await falha(/nome da aba/) })
  it('resposta vazia', async () => { resposta('', 'text/csv'); await falha(/vazia/) })
  it('HTTP 500', async () => { resposta('x', 'text/csv', 500); await falha(/HTTP 500/) })

  it('só aceita https em script.google.com (não envia o token para outro host)', async () => {
    const f = vi.fn(); vi.stubGlobal('fetch', f)
    await expect(fetchAppsScriptCsv({ url: 'https://evil.example/exec', token: 't' })).rejects.toThrow(/script\.google\.com/)
    await expect(fetchAppsScriptCsv({ url: 'http://script.google.com/x', token: 't' })).rejects.toThrow(/script\.google\.com/)
    expect(f).not.toHaveBeenCalled()
  })
})
