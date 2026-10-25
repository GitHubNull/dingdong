import type { RequestItem } from '../../services/api'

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
  
  switch (mediaType) {
    case 'image':
      return `\n\n# 🖼️ 图片预览\n# 直接访问: ${fullUrl}\n# 下载命令: curl "${fullUrl}" -o image.${fileExt}\n# 文件大小: ${request.responseLength || 'unknown'} bytes\n# 建议：可在新标签页中直接打开查看`
    case 'video':
      return `\n\n# 🎬 视频文件\n# 直接访问: ${fullUrl}\n# 下载命令: curl "${fullUrl}" -o video.${fileExt}\n# 文件大小: ${request.responseLength || 'unknown'} bytes\n# 建议：使用视频播放器打开`
    case 'audio':
      return `\n\n# 🎵 音频文件\n# 直接访问: ${fullUrl}\n# 下载命令: curl "${fullUrl}" -o audio.${fileExt}\n# 文件大小: ${request.responseLength || 'unknown'} bytes\n# 建议：使用音频播放器打开`
    case 'pdf':
      return `\n\n# 📄 PDF文档\n# 直接访问: ${fullUrl}\n# 下载命令: curl "${fullUrl}" -o document.pdf\n# 文件大小: ${request.responseLength || 'unknown'} bytes\n# 建议：使用PDF阅读器打开`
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
  
  switch (mediaType) {
    case 'image':
      return `<div class="media-preview">
        <p><strong>🖼️ 图片预览</strong></p>
        <img src="${fullUrl}" alt="Image Preview" style="max-width: 100%; max-height: 400px; border: 1px solid #ddd;" 
             onerror="this.style.display='none'; this.nextSibling.style.display='block';">
        <div style="display:none; padding: 20px; background: #f5f5f5; border: 1px solid #ddd;">
          无法加载图片预览，请直接访问：<a href="${fullUrl}" target="_blank">${fullUrl}</a>
        </div>
      </div>`
    case 'video':
      return `<div class="media-preview">
        <p><strong>🎬 视频预览</strong></p>
        <video controls style="max-width: 100%; max-height: 400px;" 
               onerror="this.style.display='none'; this.nextSibling.style.display='block';">
          <source src="${fullUrl}" type="${contentType}">
          您的浏览器不支持视频标签。
        </video>
        <div style="display:none; padding: 20px; background: #f5f5f5; border: 1px solid #ddd;">
          无法加载视频预览，请直接访问：<a href="${fullUrl}" target="_blank">${fullUrl}</a>
        </div>
      </div>`
    case 'audio':
      return `<div class="media-preview">
        <p><strong>🎵 音频预览</strong></p>
        <audio controls style="width: 100%;" 
               onerror="this.style.display='none'; this.nextSibling.style.display='block';">
          <source src="${fullUrl}" type="${contentType}">
          您的浏览器不支持音频标签。
        </audio>
        <div style="display:none; padding: 20px; background: #f5f5f5; border: 1px solid #ddd;">
          无法加载音频预览，请直接访问：<a href="${fullUrl}" target="_blank">${fullUrl}</a>
        </div>
      </div>`
    case 'pdf':
      return `<div class="media-preview">
        <p><strong>📄 PDF文档预览</strong></p>
        <iframe src="${fullUrl}" style="width: 100%; height: 400px; border: 1px solid #ddd;" 
                onerror="this.style.display='none'; this.nextSibling.style.display='block';">
        </iframe>
        <div style="display:none; padding: 20px; background: #f5f5f5; border: 1px solid #ddd;">
          无法加载PDF预览，请直接访问：<a href="${fullUrl}" target="_blank">${fullUrl}</a>
        </div>
      </div>`
    default:
      return ''
  }
}
