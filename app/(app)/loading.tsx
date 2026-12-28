// Aparece durante a navegacao entre paginas de (app); o TopNav continua visivel.
export default function AppLoading() {
  return (
    <div role="status" aria-label="Carregando" style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
      <div className="skeleton" style={{ height: '28px', width: '220px' }} />
      <div className="skeleton" style={{ height: '14px', width: '340px', maxWidth: '100%' }} />
      <div className="skeleton" style={{ height: '220px', width: '100%', marginTop: '10px' }} />
    </div>
  )
}
