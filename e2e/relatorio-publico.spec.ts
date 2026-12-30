// Pagina publica de relatorios por link secreto. A rota /api/p/dados e simulada aqui: nada chega ao banco.
import { expect, test, type Page } from '@playwright/test'

const TOKEN = 'token-de-teste-' + 'a'.repeat(28)
const META = { igreja: 'Igreja de Teste', nome: 'Painel de teste', escopo: ['estoque_saldo', 'presenca_cultos'], expira_em: '2027-01-29T00:00:00Z' }
const SALDO = { totais: { produtos: 3, unidades: 42, criticos: 1, zerados: 0 }, por_deposito: [{ deposito: 'Cozinha TESTE', unidades: 30, produtos: 2 }, { deposito: 'Salão TESTE', unidades: 12, produtos: 1 }], por_categoria: [{ categoria: 'Limpeza TESTE', unidades: 42, produtos: 3 }] }
const PRESENCA = { resumo: { cultos: 1, media_adultos: 50, media_criancas: 8, media_servindo: null as number | null }, cultos: [{ dia: '2026-12-06', turno: 'Manhã', adultos: 50, criancas: 8, total: 58, servindo: null as number | null }] }

type Corpo = { token?: string; relatorio?: string }
async function simularRota(page: Page, estado: 'ok' | 'indisponivel' | 'erro', corpos: Corpo[] = []) {
  await page.route('**/api/p/dados', async route => {
    const corpo = route.request().postDataJSON() as Corpo
    corpos.push(corpo)
    if (estado === 'indisponivel') return route.fulfill({ status: 404, contentType: 'application/json', body: JSON.stringify({ ok: false, error: 'indisponivel' }) })
    if (estado === 'erro') return route.fulfill({ status: 503, contentType: 'application/json', body: JSON.stringify({ ok: false, error: 'erro_temporario' }) })
    const dados = corpo.relatorio === 'estoque_saldo' ? SALDO : corpo.relatorio === 'presenca_cultos' ? PRESENCA : {}
    return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ ok: true, meta: META, relatorio: corpo.relatorio, dados }) })
  })
}

test.beforeEach(async ({ page }) => {
  page.on('pageerror', e => { throw e })
  await page.route('**/*.supabase.co/**', route => route.fulfill({ status: 400, contentType: 'application/json', body: '{}' }))
})

test.describe('pagina publica /p', () => {
  test('abre sem login, com cabecalhos privados e sem indexacao', async ({ page }) => {
    await simularRota(page, 'indisponivel')
    const resp = await page.goto('/p')
    expect(page.url()).toMatch(/\/p$/) // nao foi mandada para o login
    const h = resp!.headers()
    expect(h['cache-control']).toMatch(/no-(store|cache)/) // em dev o Next troca por no-cache; em producao vale o no-store do next.config
    expect(h['referrer-policy']).toBe('no-referrer')
    expect(h['x-robots-tag']).toContain('noindex')
    await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /noindex/)
  })

  test('sem token no endereco: aviso unico e nenhuma chamada a rota', async ({ page }) => {
    const corpos: Corpo[] = []
    await simularRota(page, 'ok', corpos)
    await page.goto('/p')
    await expect(page.getByRole('heading', { name: 'Link indisponível' })).toBeVisible()
    expect(corpos).toEqual([])
  })

  test('token invalido, expirado ou revogado: mesmo aviso, sem dizer o motivo', async ({ page }) => {
    await simularRota(page, 'indisponivel')
    await page.goto('/p#' + TOKEN)
    await expect(page.getByRole('heading', { name: 'Link indisponível' })).toBeVisible()
    await expect(page.getByText(/expirado/i)).toHaveCount(1) // so na frase generica "pode ter expirado ou sido desativado"
  })

  test('erro temporario oferece tentar de novo e se recupera', async ({ page }) => {
    await simularRota(page, 'erro')
    await page.goto('/p#' + TOKEN)
    await expect(page.getByRole('heading', { name: 'Não foi possível carregar' })).toBeVisible()
    await page.unroute('**/api/p/dados')
    await simularRota(page, 'ok')
    await page.getByRole('button', { name: 'Tentar de novo' }).click()
    await expect(page.getByRole('heading', { name: 'Igreja de Teste' })).toBeVisible()
  })

  test('mostra o painel: KPIs, tabela, chips e o token so no corpo do POST', async ({ page }) => {
    const corpos: Corpo[] = []
    await simularRota(page, 'ok', corpos)
    const urls: string[] = []
    page.on('request', r => urls.push(r.url()))
    await page.goto('/p#' + TOKEN)

    await expect(page.getByRole('heading', { name: 'Igreja de Teste' })).toBeVisible()
    await expect(page.getByText('Painel de teste')).toBeVisible()
    const saldo = page.getByRole('region', { name: 'Estoque: saldo' }).or(page.locator('[aria-label="Estoque: saldo"]'))
    await expect(saldo.getByText('Unidades').first()).toBeVisible()
    await expect(saldo.getByText('42').first()).toBeVisible()
    await expect(page.locator('[aria-label="Presença nos cultos"]')).toBeVisible()
    await expect(page.getByText(/sem valores em reais/)).toBeVisible()

    // token: so no corpo do POST (indice + um por relatorio liberado), nunca em URL
    expect(corpos.length).toBeGreaterThanOrEqual(3)
    expect(corpos.every(c => c.token === TOKEN)).toBe(true)
    expect(corpos.some(c => c.relatorio === 'indice')).toBe(true)
    expect(urls.some(u => u.includes(TOKEN))).toBe(false)
    const guardado = await page.evaluate(t => JSON.stringify(localStorage) + JSON.stringify(sessionStorage) + document.cookie.includes(t), TOKEN)
    expect(guardado.includes(TOKEN)).toBe(false)

    // chip esconde um relatorio; tabela troca o formato
    await page.getByRole('button', { name: 'Presença nos cultos', exact: true }).click()
    await expect(page.locator('[aria-label="Presença nos cultos"]')).toHaveCount(0)
    await saldo.getByRole('button', { name: 'Tabela' }).click()
    await expect(saldo.getByRole('cell', { name: '30' })).toBeVisible()
    await expect(saldo.getByRole('rowheader', { name: 'Cozinha TESTE' })).toBeVisible()
  })

  test('Personalizar: monta uma visao e adiciona ao painel', async ({ page }) => {
    await simularRota(page, 'ok')
    await page.goto('/p#' + TOKEN)
    await page.getByRole('button', { name: 'Personalizar' }).click()
    const modal = page.getByRole('dialog')
    await expect(modal.getByText('Prévia')).toBeVisible()
    await modal.getByLabel('Agrupar por').selectOption('categoria')
    await modal.getByRole('button', { name: 'Tabela' }).click()
    await expect(modal.getByRole('rowheader', { name: 'Limpeza TESTE' })).toBeVisible()
    await modal.getByRole('button', { name: 'Adicionar ao painel' }).click()
    await expect(page.locator('[aria-label="Visão personalizada"]')).toBeVisible()
    await page.locator('[aria-label="Visão personalizada"]').getByRole('button', { name: 'Remover' }).click()
    await expect(page.locator('[aria-label="Visão personalizada"]')).toHaveCount(0)
  })
})

test('as telas privadas continuam exigindo login', async ({ page }) => {
  for (const rota of ['/admin/relatorios-publicos', '/dashboard']) {
    await page.goto(rota)
    await expect(page).toHaveURL(/\/login$/)
  }
})
