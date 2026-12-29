// Ponta a ponta no navegador real, só das telas SEM login. O Supabase é de mentira e qualquer chamada a ele é interceptada aqui.
import { expect, test } from '@playwright/test'

const ROTAS_PROTEGIDAS = ['/dashboard', '/estoque', '/patrimonio', '/relatorios', '/ministerios', '/pendencias']

test.beforeEach(async ({ page }) => {
  page.on('pageerror', e => { throw e })
  // Nada sai para a rede: o que for ao Supabase recebe uma resposta controlada pelo teste.
  await page.route('**/*.supabase.co/**', route => route.fulfill({ status: 400, contentType: 'application/json', body: JSON.stringify({ error: 'invalid_grant', error_description: 'Invalid login credentials' }) }))
})

test.describe('sem sessão', () => {
  for (const rota of ROTAS_PROTEGIDAS) {
    test(`${rota} manda para o login`, async ({ page }) => {
      await page.goto(rota)
      await expect(page).toHaveURL(/\/login$/)
      await expect(page.getByRole('button', { name: 'Entrar', exact: true })).toBeVisible()
    })
  }

  test('rota inexistente mostra a página 404 com caminho de volta', async ({ page }) => {
    const resp = await page.goto('/essa-rota-nao-existe')
    expect(resp?.status()).toBe(404)
    await expect(page.getByRole('heading', { name: 'Página não encontrada' })).toBeVisible()
    await expect(page.getByRole('link', { name: /Voltar ao início/ })).toBeVisible()
  })
})

test.describe('login', () => {
  test('mostra os campos, o link de recuperação e recusa credenciais erradas com mensagem clara', async ({ page }) => {
    await page.goto('/login')
    await expect(page.getByPlaceholder('seu@email.com')).toBeVisible()
    await expect(page.getByRole('link', { name: 'Esqueci minha senha' })).toHaveAttribute('href', '/esqueci-senha')
    await page.getByPlaceholder('seu@email.com').fill('teste@example.invalid')
    await page.getByPlaceholder('••••••••').fill('senha-de-teste-invalida')
    await page.getByRole('button', { name: 'Entrar', exact: true }).click()
    await expect(page.getByText('E-mail ou senha incorretos.')).toBeVisible()
    await expect(page.getByRole('button', { name: 'Entrar', exact: true })).toBeEnabled() // voltou a aceitar nova tentativa
    await expect(page).toHaveURL(/\/login$/)
  })

  test('não deixa enviar com e-mail vazio (validação do navegador)', async ({ page }) => {
    await page.goto('/login')
    await page.getByRole('button', { name: 'Entrar', exact: true }).click()
    await expect(page).toHaveURL(/\/login$/)
    await expect(page.getByText('E-mail ou senha incorretos.')).toHaveCount(0)
  })
})

test.describe('recuperar senha', () => {
  test('navega do login, mostra a mesma resposta para qualquer e-mail e volta ao login', async ({ page }) => {
    await page.goto('/login')
    await page.getByRole('link', { name: 'Esqueci minha senha' }).click()
    await expect(page.getByRole('heading', { name: 'Recuperar senha' })).toBeVisible()
    await page.waitForLoadState('networkidle') // o formulario so responde depois de hidratar (primeira compilacao do dev e lenta)
    await page.route('**/*.supabase.co/auth/v1/recover*', route => route.fulfill({ status: 200, contentType: 'application/json', body: '{}' }))
    await page.getByLabel('E-mail').fill('qualquer@example.invalid')
    await page.getByRole('button', { name: 'Enviar link' }).click()
    await expect(page.getByText(/Se este e-mail tiver cadastro/)).toBeVisible()
    await page.getByRole('link', { name: 'Voltar para o login' }).click()
    await expect(page).toHaveURL(/\/login$/)
  })

  test('limite de envios (429) avisa o usuário em vez de fingir sucesso', async ({ page }) => {
    await page.goto('/esqueci-senha')
    await page.route('**/*.supabase.co/auth/v1/recover*', route => route.fulfill({ status: 429, contentType: 'application/json', body: JSON.stringify({ msg: 'rate limit', error_code: 'over_email_send_rate_limit' }) }))
    await page.getByLabel('E-mail').fill('qualquer@example.invalid')
    await page.getByRole('button', { name: 'Enviar link' }).click()
    // o anunciador de rotas do Next também tem role=alert: filtra pelo texto
    await expect(page.getByRole('alert').filter({ hasText: 'Muitas tentativas' })).toBeVisible()
  })
})
