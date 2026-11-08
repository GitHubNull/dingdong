import type { RequestItem } from '../../services/api'
import { i18n } from '@/i18n'

/**
 * 检测内容类型是否为可渲染的媒体类型
 */
export function isRenderableMediaType(contentType: string): { isRenderable: boolean; mediaType: string } {
  if (!contentType) return { isRenderable: false, mediaType: 'unknown' }
  
  const type = contentType.toLowerCase().split(';')[0].trim()
  
  // 图片类型
  if (type.startsWith('image/')) {
    return { isRenderable: true, mediaType: 'image' }
  }
  
  // 视频类型
  if (type.startsWith('video/')) {
    return { isRenderable: true, mediaType: 'video' }
  }
  
  // 音频类型
  if (type.startsWith('audio/')) {
    return { isRenderable: true, mediaType: 'audio' }
  }
  
  // PDF类型
  if (type === 'application/pdf') {
    return { isRenderable: true, mediaType: 'pdf' }
  }
  
  return { isRenderable: false, mediaType: 'text' }
}

/**
 * 为媒体类型生成渲染提示和预览
 */
export function generateMediaRenderHint(request: RequestItem): string {
  const contentType = request.contentType || ''
  const { isRenderable, mediaType } = isRenderableMediaType(contentType)
  
  if (!isRenderable) return ''
  
  const protocol = request.isTLS ? 'https://' : 'http://'
  const fullUrl = `${protocol}${request.host}${request.url || request.path || ''}`
  const fileExt = contentType.split('/')[1] || 'file'
  
  const size = request.responseLength || 'unknown'
  switch (mediaType) {
    case 'image':
      return i18n.global.t('request.raw.mediaHintImage', { url: fullUrl, ext: fileExt, size })
    case 'video':
      return i18n.global.t('request.raw.mediaHintVideo', { url: fullUrl, ext: fileExt, size })
    case 'audio':
      return i18n.global.t('request.raw.mediaHintAudio', { url: fullUrl, ext: fileExt, size })
    case 'pdf':
      return i18n.global.t('request.raw.mediaHintPdf', { url: fullUrl, size })
    default:
      return ''
  }
}

/**
 * 生成媒体预览HTML（用于在界面中显示）
 */
export function generateMediaPreviewHtml(request: RequestItem): string {
  const contentType = request.contentType || ''
  const { isRenderable, mediaType } = isRenderableMediaType(contentType)
  
  if (!isRenderable) return ''
  
  const protocol = request.isTLS ? 'https://' : 'http://'
  const fullUrl = `${protocol}${request.host}${request.url || request.path || ''}`
  
  const loadFail = (typeKey: string) => i18n.global.t('request.raw.mediaLoadFail', {
    type: i18n.global.t(typeKey)
  })
  switch (mediaType) {
    case 'image':
      return `<div class="media-preview">
        <p><strong>${i18n.global.t('request.raw.mediaHtmlImageTitle')}</strong></p>
        <img src="${fullUrl}" alt="Image Preview" style="max-width: 100%; max-height: 400px; border: 1px solid #ddd;"
             onerror="this.style.display='none'; this.nextSibling.style.display='block';">
        <div style="display:none; padding: 20px; background: #f5f5f5; border: 1px solid #ddd;">
          ${loadFail('request.raw.mediaTypeImage')}<a href="${fullUrl}" target="_blank">${fullUrl}</a>
        </div>
      </div>`
    case 'video':
      return `<div class="media-preview">
        <p><strong>${i18n.global.t('request.raw.mediaHtmlVideoTitle')}</strong></p>
        <video controls style="max-width: 100%; max-height: 400px;"
               onerror="this.style.display='none'; this.nextSibling.style.display='block';">
          <source src="${fullUrl}" type="${contentType}">
          ${i18n.global.t('request.raw.mediaVideoUnsupported')}
        </video>
        <div style="display:none; padding: 20px; background: #f5f5f5; border: 1px solid #ddd;">
          ${loadFail('request.raw.mediaTypeVideo')}<a href="${fullUrl}" target="_blank">${fullUrl}</a>
        </div>
      </div>`
    case 'audio':
      return `<div class="media-preview">
        <p><strong>${i18n.global.t('request.raw.mediaHtmlAudioTitle')}</strong></p>
        <audio controls style="width: 100%;"
               onerror="this.style.display='none'; this.nextSibling.style.display='block';">
          <source src="${fullUrl}" type="${contentType}">
          ${i18n.global.t('request.raw.mediaAudioUnsupported')}
        </audio>
        <div style="display:none; padding: 20px; background: #f5f5f5; border: 1px solid #ddd;">
          ${loadFail('request.raw.mediaTypeAudio')}<a href="${fullUrl}" target="_blank">${fullUrl}</a>
        </div>
      </div>`
    case 'pdf':
      return `<div class="media-preview">
        <p><strong>${i18n.global.t('request.raw.mediaHtmlPdfTitle')}</strong></p>
        <iframe src="${fullUrl}" style="width: 100%; height: 400px; border: 1px solid #ddd;"
                onerror="this.style.display='none'; this.nextSibling.style.display='block';">
        </iframe>
        <div style="display:none; padding: 20px; background: #f5f5f5; border: 1px solid #ddd;">
          ${loadFail('request.raw.mediaTypePdf')}<a href="${fullUrl}" target="_blank">${fullUrl}</a>
        </div>
      </div>`
    default:
      return ''
  }
}
