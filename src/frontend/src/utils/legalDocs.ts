// ?raw 直读仓库根的法律文档，保证与 GitHub 上的文本单一来源。
// 相对路径依赖目录层级（src/utils 距仓库根 4 层），移动本文件需同步调整。
import licenseText from '../../../../LICENSE?raw'
import disclaimerZh from '../../../../DISCLAIMER.md?raw'
import disclaimerEn from '../../../../DISCLAIMER.en.md?raw'

export interface LegalDocs {
  license: string
  disclaimer: { zh: string; en: string }
}

export function getLegalDocs(): LegalDocs {
  return {
    license: licenseText,
    disclaimer: { zh: disclaimerZh, en: disclaimerEn }
  }
}
