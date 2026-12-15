import { useEffect, useState } from 'react'
import { Capacitor } from '@capacitor/core'
import { CONFIG } from '../config.js'
import { SEED as EXEMPLO, VAZIO } from '../data.js'

/* O app ligado ao banco começa vazio e guarda em outra gaveta: nunca mistura exemplo com dado real. */
const SEED = CONFIG.DEMO ? EXEMPLO : VAZIO
const KEY = CONFIG.DEMO ? 'raizes-familia-v1' : 'raizes-familia-real-v1'

export function loadState() {
  try { const raw = localStorage.getItem(KEY); if (raw) return { ...structuredClone(SEED), ...JSON.parse(raw) } } catch (e) { /* sem armazenamento */ }
  return { ...structuredClone(SEED), onboarded: false, pin: '', letra: 1, esconder: false }
}
export function saveState(s) { try { localStorage.setItem(KEY, JSON.stringify(s)) } catch (e) { /* ignora */ } }
export function resetState() { try { localStorage.removeItem(KEY) } catch (e) { /* ignora */ } }

export const brl = v => 'R$ ' + Math.abs(v).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
export const kg = v => v.toLocaleString('pt-BR', { maximumFractionDigits: 1 }) + ' kg'

/* Leitura em voz alta: plugin nativo no Android, Web Speech no navegador. */
let TTS = null
export async function falar(texto) {
  try {
    if (Capacitor.isNativePlatform()) {
      if (!TTS) TTS = (await import('@capacitor-community/text-to-speech')).TextToSpeech
      await TTS.stop().catch(() => {})
      await TTS.speak({ text: texto, lang: 'pt-BR', rate: 0.95 })
      return
    }
    if ('speechSynthesis' in window) {
      speechSynthesis.cancel()
      const u = new SpeechSynthesisUtterance(texto); u.lang = 'pt-BR'; u.rate = 0.95
      await new Promise(res => { u.onend = res; u.onerror = res; speechSynthesis.speak(u) })
    }
  } catch (e) { /* sem voz disponível */ }
}
export async function pararFala() {
  try { if (TTS) await TTS.stop(); if ('speechSynthesis' in window) speechSynthesis.cancel() } catch (e) { /* ignora */ }
}

export function useOnline() {
  const [on, setOn] = useState(typeof navigator === 'undefined' ? true : navigator.onLine)
  useEffect(() => {
    const a = () => setOn(true), b = () => setOn(false)
    addEventListener('online', a); addEventListener('offline', b)
    return () => { removeEventListener('online', a); removeEventListener('offline', b) }
  }, [])
  return on
}

export function vibrar() { try { navigator.vibrate && navigator.vibrate(12) } catch (e) { /* ignora */ } }

/* Fotos: reduz no próprio celular (máx. 1024 px, JPEG) e calcula a impressão digital (SHA-256) sem enviar a imagem. */
export function lerFoto(file, max = 1024) {
  return new Promise((res, rej) => {
    const url = URL.createObjectURL(file); const img = new Image()
    img.onload = () => {
      const k = Math.min(1, max / Math.max(img.width, img.height))
      const c = document.createElement('canvas'); c.width = Math.round(img.width * k); c.height = Math.round(img.height * k)
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height); URL.revokeObjectURL(url)
      res(c.toDataURL('image/jpeg', 0.72))
    }
    img.onerror = rej; img.src = url
  })
}
export async function impressao(dataUrl) {
  try {
    const bytes = new TextEncoder().encode(dataUrl)
    const h = await crypto.subtle.digest('SHA-256', bytes)
    const hex = [...new Uint8Array(h)].map(b => b.toString(16).padStart(2, '0')).join('')
    return hex.slice(0, 4) + '…' + hex.slice(-4)
  } catch (e) { let x = 0; for (let i = 0; i < dataUrl.length; i += 97) x = (x * 31 + dataUrl.charCodeAt(i)) >>> 0; const h = x.toString(16).padStart(8, '0'); return h.slice(0, 4) + '…' + h.slice(4) }
}

/* Impressão digital completa (SHA-256 em hexadecimal), a que vai para evid_hash no banco. */
export async function sha256(texto) {
  const h = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(texto))
  return [...new Uint8Array(h)].map(b => b.toString(16).padStart(2, '0')).join('')
}
