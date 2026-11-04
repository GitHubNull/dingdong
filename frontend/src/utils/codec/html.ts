/**
 * HTML 实体编解码
 * 编码：五个保留字符用命名实体，非 ASCII 用 &#xXXXX;
 * 解码：命名实体（常用表）+ 十进制/十六进制数字实体
 */

const NAMED_ENTITIES: Record<string, string> = {
  amp: '&', lt: '<', gt: '>', quot: '"', apos: "'",
  nbsp: ' ', copy: '©', reg: '®', trade: '™',
  hellip: '…', mdash: '—', ndash: '–',
  lsquo: '‘', rsquo: '’', ldquo: '“', rdquo: '”',
  sbquo: '‚', bdquo: '„', dagger: '†', Dagger: '‡',
  bull: '•', prime: '′', Prime: '″', permil: '‰',
  lsaquo: '‹', rsaquo: '›', euro: '€',
  pound: '£', yen: '¥', cent: '¢', curren: '¤',
  brvbar: '¦', uml: '¨', ordf: 'ª', ordm: 'º',
  iexcl: '¡', iquest: '¿', shy: '­', macr: '¯',
  acute: '´', micro: 'µ', para: '¶', middot: '·',
  cedil: '¸', sup1: '¹', sup2: '²', sup3: '³',
  frac14: '¼', frac12: '½', frac34: '¾',
  times: '×', divide: '÷', minus: '−', deg: '°',
  plusmn: '±', szlig: 'ß',
  Agrave: 'À', Aacute: 'Á', Acirc: 'Â', Atilde: 'Ã',
  Auml: 'Ä', Aring: 'Å', AElig: 'Æ', Ccedil: 'Ç',
  Egrave: 'È', Eacute: 'É', Ecirc: 'Ê', Euml: 'Ë',
  Igrave: 'Ì', Iacute: 'Í', Icirc: 'Î', Iuml: 'Ï',
  ETH: 'Ð', Ntilde: 'Ñ', Ograve: 'Ò', Oacute: 'Ó',
  Ocirc: 'Ô', Otilde: 'Õ', Ouml: 'Ö', Oslash: 'Ø',
  Ugrave: 'Ù', Uacute: 'Ú', Ucirc: 'Û', Uuml: 'Ü',
  Yacute: 'Ý', THORN: 'Þ',
  agrave: 'à', aacute: 'á', acirc: 'â', atilde: 'ã',
  auml: 'ä', aring: 'å', aelig: 'æ', ccedil: 'ç',
  egrave: 'è', eacute: 'é', ecirc: 'ê', euml: 'ë',
  igrave: 'ì', iacute: 'í', icirc: 'î', iuml: 'ï',
  eth: 'ð', ntilde: 'ñ', ograve: 'ò', oacute: 'ó',
  ocirc: 'ô', otilde: 'õ', ouml: 'ö', oslash: 'ø',
  ugrave: 'ù', uacute: 'ú', ucirc: 'û', uuml: 'ü',
  yacute: 'ý', thorn: 'þ', yuml: 'ÿ'
}

const NAMED_RE = /^[A-Za-z][A-Za-z0-9]*$/

/** HTML 实体编码：&<>"' 用命名实体，非 ASCII 用 &#xHEX; */
export function htmlEntityEncode(text: string): string {
  let out = ''
  for (const ch of text) {
    const cp = ch.codePointAt(0) as number
    if (cp > 0x7f) {
      out += `&#x${cp.toString(16).toUpperCase()};`
      continue
    }
    switch (ch) {
      case '&': out += '&amp;'; break
      case '<': out += '&lt;'; break
      case '>': out += '&gt;'; break
      case '"': out += '&quot;'; break
      case "'": out += '&apos;'; break
      default: out += ch
    }
  }
  return out
}

/** HTML 实体解码：未知名称原样保留，非法码点原样保留 */
export function htmlEntityDecode(text: string): string {
  return text.replace(
    /&(#x[0-9a-fA-F]+|#\d+|[A-Za-z][A-Za-z0-9]*);/g,
    (whole, body: string) => {
      if (body.startsWith('#x') || body.startsWith('#X')) {
        return decodeCodePoint(parseInt(body.slice(2), 16), whole)
      }
      if (body.startsWith('#')) {
        return decodeCodePoint(parseInt(body.slice(1), 10), whole)
      }
      if (!NAMED_RE.test(body)) return whole
      return NAMED_ENTITIES[body] ?? whole
    }
  )
}

function decodeCodePoint(cp: number, fallback: string): string {
  if (!Number.isFinite(cp) || cp < 0 || cp > 0x10ffff || (cp >= 0xd800 && cp <= 0xdfff)) {
    return fallback
  }
  return String.fromCodePoint(cp)
}
