export type CertificatePlatform = 'linux' | 'macos' | 'windows'

export interface CertificateGuideStep {
  /** 中文兜底文案，展示一律走 titleKey 对应的 i18n 键 */
  title: string
  description: string
  titleKey: string
  descKey: string
  command?: string
}

export interface CertificateGuide {
  label: string
  summary: string
  summaryKey: string
  steps: CertificateGuideStep[]
}

const step = (
  plat: CertificatePlatform,
  index: number,
  title: string,
  description: string,
  command?: string
): CertificateGuideStep => ({
  title,
  description,
  titleKey: `settings.certGuide.platforms.${plat}.step${index}Title`,
  descKey: `settings.certGuide.platforms.${plat}.step${index}Desc`,
  ...(command ? { command } : {})
})

export const certificateGuides: Record<CertificatePlatform, CertificateGuide> = {
  linux: {
    label: 'Linux',
    summary: 'Chrome / Chromium / Edge 使用 NSS 用户证书库；Firefox 需要单独导入。',
    summaryKey: 'settings.certGuide.platforms.linux.summary',
    steps: [
      step('linux', 0, '下载根 CA', '启动代理并配置浏览器代理后，打开 http://dingdong/ 下载证书。',
        'cp ~/.local/share/com.dingdong.desktop/certs/ca.crt ./dingdong-ca.crt'),
      step('linux', 1, '导入 NSS 用户库', '让当前用户的 Chrome、Chromium 和 Edge 信任根证书。',
        'certutil -d sql:$HOME/.pki/nssdb -A -t "C,," -n "Dingdong CA" -i dingdong-ca.crt'),
      step('linux', 2, '配置系统信任', '命令行工具与系统应用使用系统 CA 存储；一键安装会自动完成此步。',
        'sudo install -m 644 dingdong-ca.crt /usr/local/share/ca-certificates/dingdong.crt && sudo update-ca-certificates'),
      step('linux', 3, '重启浏览器', '完全退出并重新打开浏览器；Firefox 请在隐私与安全设置中手动导入 CA。')
    ]
  },
  macos: {
    label: 'macOS',
    summary: '将根 CA 加入系统钥匙串并设置为受信任，随后重启浏览器。',
    summaryKey: 'settings.certGuide.platforms.macos.summary',
    steps: [
      step('macos', 0, '下载根 CA', '通过证书下载页取得 dingdong-ca.crt，或从本机证书目录复制。'),
      step('macos', 1, '加入系统钥匙串', '在终端执行命令，或将证书拖入“钥匙串访问 → 系统”。',
        'sudo security add-trusted-cert -d -r trustRoot -k /Library/Keychains/System.keychain dingdong-ca.crt'),
      step('macos', 2, '校验证书', '确认系统可以验证证书，并在钥匙串访问中检查信任设置。',
        'security verify-cert -c dingdong-ca.crt'),
      step('macos', 3, '重启浏览器', '完全退出并重新打开浏览器，使新的信任配置生效。')
    ]
  },
  windows: {
    label: 'Windows',
    summary: '导入“受信任的根证书颁发机构”，当前用户即可生效。',
    summaryKey: 'settings.certGuide.platforms.windows.summary',
    steps: [
      step('windows', 0, '下载根 CA', '通过证书下载页取得 dingdong-ca.crt，或从本机证书目录复制。'),
      step('windows', 1, '导入当前用户根存储', '在证书所在目录打开终端并执行 certutil。',
        'certutil -addstore -user Root dingdong-ca.crt'),
      step('windows', 2, '确认证书', '运行 certmgr.msc，在“受信任的根证书颁发机构 → 证书”中检查。',
        'certmgr.msc'),
      step('windows', 3, '重启浏览器', '完全退出并重新打开浏览器，使新的信任配置生效。')
    ]
  }
}
