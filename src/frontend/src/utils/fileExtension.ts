/**
 * URL 文件扩展名白名单（与后端 src/backend/src/proxy/ext.rs 镜像，改动需同步）。
 * 只认常见真实扩展名；UUID/长串等伪扩展名一律按未知（空串）处理。
 */

const KNOWN_EXTENSIONS = new Set([
  // 文档/网页
  'html', 'htm', 'shtml', 'xhtml', 'css', 'js', 'mjs', 'cjs', 'json', 'map', 'xml', 'txt',
  'csv', 'tsv', 'md', 'yaml', 'yml', 'pdf', 'rtf', 'epub', 'doc', 'docx', 'xls', 'xlsx', 'ppt',
  'pptx', 'odt', 'ods', 'odp',
  // 压缩包
  'zip', 'rar', '7z', 'tar', 'gz', 'tgz', 'bz2', 'xz', 'zst',
  // 图片
  'png', 'jpg', 'jpeg', 'gif', 'webp', 'svg', 'ico', 'bmp', 'avif', 'tif', 'tiff', 'heic',
  // 音视频
  'mp3', 'm4a', 'aac', 'ogg', 'wav', 'flac', 'mp4', 'm4v', 'webm', 'avi', 'mov', 'mkv', 'mpg',
  'mpeg', 'flv',
  // 字体
  'woff', 'woff2', 'ttf', 'otf', 'eot',
  // 程序/二进制
  'wasm', 'apk', 'ipa', 'exe', 'msi', 'dmg', 'deb', 'rpm', 'iso', 'bin', 'jar', 'class', 'swf'
])

const MAX_EXTENSION_LEN = 10

/** 清洗扩展名：不在白名单（或含非字母数字、超长）返回空串。 */
export function sanitizeFileExtension(value: string | null | undefined): string {
  if (!value) return ''
  const extension = value.trim()
  if (
    extension.length === 0 ||
    extension.length > MAX_EXTENSION_LEN ||
    !/^[a-z0-9]+$/i.test(extension)
  ) {
    return ''
  }
  const lowered = extension.toLowerCase()
  return KNOWN_EXTENSIONS.has(lowered) ? lowered : ''
}
