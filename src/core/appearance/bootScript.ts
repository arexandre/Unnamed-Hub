import { APPEARANCE_CACHE_KEY, PALETTE_PRESETS } from './presets';

const INLINE_SCRIPT_ESCAPES: Record<string, string> = {
  '<': '\\u003c',
  '>': '\\u003e',
  '&': '\\u0026',
  '\u2028': '\\u2028',
  '\u2029': '\\u2029',
};

export function serializeInlineScriptValue(value: string | Record<string, string>): string {
  return JSON.stringify(value).replace(/[<>&\u2028\u2029]/g, (character) => INLINE_SCRIPT_ESCAPES[character]);
}

/**
 * Micro-script inline (sem dependências) executado no <head> antes da hidratação.
 * Lê o cache de aparência do localStorage e aplica somente `--bg-canvas`,
 * evitando flash de cor ao reabrir o PWA. Valida hex; qualquer falha é silenciosa.
 */
export function buildAppearanceBootScript(): string {
  const presetMap: Record<string, string> = {};
  for (const p of PALETTE_PRESETS) presetMap[p.key] = p.tokens.bgCanvas;
  return `(function(){try{var raw=localStorage.getItem(${serializeInlineScriptValue(
    APPEARANCE_CACHE_KEY
  )});if(!raw)return;var a=JSON.parse(raw);if(!a||typeof a!=='object')return;var m=${serializeInlineScriptValue(
    presetMap
  )};var re=/^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/;var c=a.customColors&&a.customColors.bgCanvas;var v=(typeof c==='string'&&re.test(c.trim()))?c.trim():m[a.palettePreset];if(typeof v==='string'&&re.test(v)){document.documentElement.style.setProperty('--bg-canvas',v);}}catch(e){}})();`;
}
