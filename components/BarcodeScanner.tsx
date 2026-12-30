'use client'
import { useEffect, useRef, useState } from 'react'
import { mensagemDeErro, nomeDoErro } from '@/lib/erro'

const FORMATS = ['ean_13', 'ean_8', 'code_128', 'code_39', 'qr_code']

// API nativa do navegador, ausente em parte deles (ex.: Safari); o TypeScript do projeto nao traz o tipo
type DetectorNativo = {
  new (opts: { formats: string[] }): { detect(src: HTMLVideoElement): Promise<{ rawValue: string }[]> }
  getSupportedFormats(): Promise<string[]>
}

function cameraErrorMessage(e: unknown) {
  const nome = nomeDoErro(e)
  const detalhe = mensagemDeErro(e)
  if (nome === 'NotAllowedError') return 'Acesso à câmera negado. Libere a câmera nas permissões do navegador ou digite o código manualmente.'
  if (nome === 'NotFoundError') return 'Nenhuma câmera encontrada. Digite o código manualmente.'
  return 'Não foi possível usar a câmera. Digite o código manualmente.' + (detalhe ? ` (${detalhe})` : '')
}

// Usa o BarcodeDetector nativo quando existe; no Safari/iOS e afins, cai para o ZXing
export default function BarcodeScanner({ onCode, onError, onCancel }: {
  onCode: (code: string) => void
  onError: (message: string) => void
  onCancel: () => void
}) {
  const videoRef = useRef<HTMLVideoElement>(null)
  const [ready, setReady] = useState(false)
  const callbacks = useRef({ onCode, onError })
  useEffect(() => { callbacks.current = { onCode, onError } })

  useEffect(() => {
    let cancelled = false
    let done = false
    let stop = () => {}

    const found = (code: string) => {
      if (cancelled || done) return
      done = true
      callbacks.current.onCode(code)
    }

    async function nativeDetector() {
      const Detector = (window as unknown as { BarcodeDetector?: DetectorNativo }).BarcodeDetector
      if (!Detector) return null
      try {
        const supported: string[] = await Detector.getSupportedFormats()
        const formats = FORMATS.filter(f => supported.includes(f))
        return formats.includes('ean_13') ? new Detector({ formats }) : null
      } catch { return null }
    }

    async function start() {
      if (!navigator.mediaDevices?.getUserMedia) {
        callbacks.current.onError('Este navegador não permite usar a câmera. Digite o código manualmente.')
        return
      }
      let stream: MediaStream | null = null
      try {
        stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } })
        const video = videoRef.current
        const stopStream = () => stream!.getTracks().forEach(t => t.stop())
        if (cancelled || !video) { stopStream(); return }
        stop = stopStream

        const detector = await nativeDetector()
        if (cancelled) return

        if (detector) {
          video.srcObject = stream
          await video.play()
          const tick = async () => {
            if (cancelled || done) return
            try {
              const codes = await detector.detect(video)
              if (codes.length > 0) { found(codes[0].rawValue); return }
            } catch { /* quadro ainda não disponível */ }
            requestAnimationFrame(tick)
          }
          requestAnimationFrame(tick)
        } else {
          const { BrowserMultiFormatReader } = await import('@zxing/browser')
          if (cancelled) return
          const controls = await new BrowserMultiFormatReader().decodeFromStream(stream, video, result => {
            if (result) found(result.getText())
          })
          stop = () => { controls.stop(); stopStream() }
          if (cancelled) stop()
        }
        setReady(true)
      } catch (e) {
        stream?.getTracks().forEach(t => t.stop())
        if (!cancelled) callbacks.current.onError(cameraErrorMessage(e))
      }
    }

    start()
    return () => { cancelled = true; stop() }
  }, [])

  return (
    <div style={{ marginBottom: '16px', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '10px' }}>
      <video ref={videoRef} style={{ width: '100%', maxWidth: '400px', borderRadius: '12px', border: '2px solid var(--brand)' }} muted playsInline />
      <div style={{ fontSize: '12px', color: 'var(--text-3)' }}>{ready ? 'Aponte a câmera para o código de barras' : 'Abrindo câmera...'}</div>
      <button onClick={onCancel} style={{ padding: '10px 24px', borderRadius: '99px', background: 'var(--empty)', color: '#fff', border: 'none', cursor: 'pointer', fontSize: '14px' }}>Cancelar</button>
    </div>
  )
}
