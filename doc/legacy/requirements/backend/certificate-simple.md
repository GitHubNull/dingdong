# 简化的证书管理需求

> **历史资料（2026-10-26 归档）**：本文件描述迁移前的 Wails/Go/Electron 方案，仅用于行为与需求参考。
> 当前目标实现是 **Tauri v2 + Rust**；执行以仓库根 `AGENTS.md` 与 `docs/rust-tauri-migration.md` 为准。
> 旧 Go/Wails 代码已冻结，禁止依据本文继续开发或新增功能。



## 🎯 目标明确：仅用于HTTPS流量拦截

这是一个**代理抓包工具**，不是CA机构，证书管理的唯一目的是**让浏览器信任我们的代理，以便拦截HTTPS流量进行分析**。

## 📋 实际需求

### 1. 基础证书生成

```go
// internal/proxy/certificate_simple.go
type SimpleCertificateManager struct {
    RootCA      *x509.Certificate
    RootKey     *rsa.PrivateKey
    CertCache   map[string]*tls.Certificate
    CacheMutex  sync.RWMutex
    CertDir     string
}

// 只需要这几个基本功能
func (cm *SimpleCertificateManager) GenerateRootCA() error
func (cm *SimpleCertificateManager) GenerateCertForHost(hostname string) (*tls.Certificate, error)
func (cm *SimpleCertificateManager) GetRootCAPEM() ([]byte, error)
func (cm *SimpleCertificateManager) InstallRootCAHelper() error // 提供安装指导
```

### 2. 根证书生成（一次性）

```go
func (cm *SimpleCertificateManager) GenerateRootCA() error {
    // 生成RSA私钥
    priv, err := rsa.GenerateKey(rand.Reader, 2048)
    if err != nil {
        return fmt.Errorf("生成私钥失败: %w", err)
    }

    // 创建证书模板
    template := x509.Certificate{
        SerialNumber: big.NewInt(1),
        Subject: pkix.Name{
            CommonName:         "Proxy Tool Root CA",
            Organization:       []string{"Proxy Tool"},
            OrganizationalUnit: []string{"Development"},
            Country:            []string{"CN"},
        },
        NotBefore:             time.Now(),
        NotAfter:              time.Now().Add(365 * 24 * time.Hour), // 1年有效期
        KeyUsage:              x509.KeyUsageCertSign | x509.KeyUsageCRLSign,
        BasicConstraintsValid: true,
        IsCA:                  true,
        MaxPathLen:            0,
    }

    // 自签名
    certDER, err := x509.CreateCertificate(rand.Reader, &template, &template, &priv.PublicKey, priv)
    if err != nil {
        return fmt.Errorf("创建根证书失败: %w", err)
    }

    // 解析证书
    cert, err := x509.ParseCertificate(certDER)
    if err != nil {
        return fmt.Errorf("解析根证书失败: %w", err)
    }

    cm.RootCA = cert
    cm.RootKey = priv

    // 保存到文件（可选）
    return cm.saveRootCA()
}
```

### 3. 域名证书动态生成

```go
func (cm *SimpleCertificateManager) GenerateCertForHost(hostname string) (*tls.Certificate, error) {
    // 检查缓存
    cm.CacheMutex.RLock()
    if cert, exists := cm.CertCache[hostname]; exists {
        cm.CacheMutex.RUnlock()
        return cert, nil
    }
    cm.CacheMutex.RUnlock()

    // 生成新的私钥
    priv, err := rsa.GenerateKey(rand.Reader, 2048)
    if err != nil {
        return nil, fmt.Errorf("生成域名证书私钥失败: %w", err)
    }

    // 创建证书模板
    template := x509.Certificate{
        SerialNumber: big.NewInt(time.Now().UnixNano()),
        Subject: pkix.Name{
            CommonName: hostname,
        },
        DNSNames:    []string{hostname},
        NotBefore:   time.Now(),
        NotAfter:    time.Now().Add(30 * 24 * time.Hour), // 30天有效期
        KeyUsage:    x509.KeyUsageKeyEncipherment | x509.KeyUsageDigitalSignature,
        ExtKeyUsage: []x509.ExtKeyUsage{x509.ExtKeyUsageServerAuth},
    }

    // 用根证书签名
    certDER, err := x509.CreateCertificate(rand.Reader, &template, cm.RootCA, &priv.PublicKey, cm.RootKey)
    if err != nil {
        return nil, fmt.Errorf("签发域名证书失败: %w", err)
    }

    // 创建TLS证书
    cert := &tls.Certificate{
        Certificate: [][]byte{certDER, cm.RootCA.Raw},
        PrivateKey:  priv,
    }

    // 缓存证书
    cm.CacheMutex.Lock()
    cm.CertCache[hostname] = cert
    cm.CacheMutex.Unlock()

    return cert, nil
}
```

### 4. 用户证书安装指导

```go
// 提供简单的安装指导，不自动安装
func (cm *SimpleCertificateManager) GetInstallationInstructions() map[string]string {
    return map[string]string{
        "windows": `
1. 导出根证书: 点击"导出根证书"按钮
2. 双击 root-ca.crt 文件
3. 点击"安装证书"
4. 选择"本地计算机" → "下一步"
5. 选择"将所有证书都放入下列存储" → "浏览"
6. 选择"受信任的根证书颁发机构" → "确定"
7. 完成安装`,
        
        "macos": `
1. 导出根证书: 点击"导出根证书"按钮
2. 双击 root-ca.crt 文件
3. 在"钥匙串访问"中找到证书
4. 双击证书 → 展开"信任"
5. 将"SSL"设置为"始终信任"
6. 输入密码确认`,
        
        "linux": `
1. 导出根证书: 点击"导出根证书"按钮
2. 复制到系统证书目录:
   sudo cp root-ca.crt /usr/local/share/ca-certificates/
3. 更新证书库:
   sudo update-ca-certificates
4. 重启浏览器`,
    }
}
```

## 🚫 **移除的过度复杂功能**

### 删除这些不必要的功能：

1. **证书撤销机制** - 本地工具无需撤销
2. **OCSP验证** - 自签名证书无需在线验证  
3. **证书链验证** - 简单的一级CA就足够
4. **密钥加密存储** - 本地开发工具，明文存储即可
5. **证书轮换** - 一年重新生成一次根证书即可
6. **复杂的权限管理** - 本地工具无需复杂权限

## ✅ **实际的配置文件**

```yaml
# 简化的证书配置
certificate:
  # 基本设置
  root_ca_path: "./certs/root-ca.crt"
  root_key_path: "./certs/root-ca.key"
  
  # 缓存设置
  cache_size: 1000        # 最多缓存1000个域名证书
  cache_ttl: "24h"        # 缓存24小时
  
  # 证书有效期
  root_ca_validity: "365d"    # 根证书1年
  domain_cert_validity: "30d" # 域名证书30天
  
  # 自动清理
  auto_cleanup: true      # 程序退出时清理临时证书
```

## 🎯 **真正需要关注的问题**

对于代理抓包工具，应该关注：

1. **用户体验** - 证书安装指导要清晰
2. **兼容性** - 主流浏览器都能正常工作
3. **性能** - 证书生成不能影响代理性能
4. **清理** - 程序退出时清理临时文件
5. **错误处理** - 证书安装失败时的处理

## 📝 **总结**

您完全正确！一个代理抓包工具：
- **不是CA机构**，不需要企业级证书管理
- **只需要欺骗浏览器**，让它信任我们的代理
- **目标是拦截流量**，不是提供安全服务
- **用户自行承担风险**，我们只提供工具

简单的自签名根证书 + 动态域名证书生成就完全够用了！