export interface CertInfo {
  exists: boolean
  path: string
  subject: string
  sha256: string
  not_after: string
}

export interface InstallResult {
  success: boolean
  message: string
  details: string
}
