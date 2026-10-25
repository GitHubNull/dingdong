# 项目管理系统设计文档

> **历史资料（2026-10-26 归档）**：本文件描述迁移前的 Wails/Go/Electron 方案，仅用于行为与需求参考。
> 当前目标实现是 **Tauri v2 + Rust**；执行以仓库根 `AGENTS.md` 与 `docs/rust-tauri-migration.md` 为准。
> 旧 Go/Wails 代码已冻结，禁止依据本文继续开发或新增功能。



## 1. 项目管理概述

项目管理系统是代理抓包工具的核心功能之一，为用户提供完整的项目生命周期管理能力。每个项目是一个独立的文件，包含项目配置、HTTP(S)请求数据、WebSocket通信数据、重放历史记录以及插件状态等完整信息。

### 1.1 设计目标

- **统一管理**: 将相关的抓包数据统一组织在项目中
- **数据完整性**: 保证项目数据的完整性和一致性
- **格式兼容**: 支持多种主流格式的导入导出
- **版本管理**: 提供项目文件版本兼容性支持
- **性能优化**: 大数据量项目的高效处理

### 1.2 核心特性

- 📁 统一的项目文件格式 (.pproj)
- 🔄 多格式导入导出支持
- 💾 自动保存和备份机制
- 🏷️ 项目标签和分类管理
- 📊 项目数据统计和分析
- 🔍 跨项目数据搜索
- 📋 项目模板系统

## 2. 项目文件格式

### 2.1 文件结构设计

项目文件采用 `.pproj` 扩展名，内部为JSON格式，支持压缩和加密：

```
project.pproj
├── metadata          # 项目元信息
├── config            # 项目配置
├── httpData          # HTTP(S)数据集合
├── wsData            # WebSocket数据集合
├── replayHistory     # 重放历史记录
├── pluginStates      # 插件状态数据
└── attachments       # 附件数据 (可选)
```

### 2.2 详细数据结构

#### 2.2.1 项目元信息 (Metadata)
```typescript
interface ProjectMetadata {
  name: string;                 // 项目名称
  description: string;          // 项目描述
  version: string;              // 项目版本
  author: string;               // 项目作者
  createdAt: Date;              // 创建时间
  updatedAt: Date;              // 更新时间
  tags: string[];               // 项目标签
  category: string;             // 项目分类
  fileFormat: string;           // 文件格式版本
  checksum: string;             // 文件校验和
  encryption?: {                // 加密信息 (可选)
    algorithm: string;
    keyDerivation: string;
  };
}
```

#### 2.2.2 项目配置 (Config)
```typescript
interface ProjectConfig {
  // 代理配置
  proxyConfig: {
    port: number;
    enableHTTPS: boolean;
    enableWebSocket: boolean;
    certificatePath?: string;
    upstreamProxy?: string;
  };
  
  // 过滤器配置
  filterConfig: {
    includePatterns: string[];    // 包含模式
    excludePatterns: string[];    // 排除模式
    methodFilters: string[];      // HTTP方法过滤
    statusCodeFilters: number[];  // 状态码过滤
    contentTypeFilters: string[]; // 内容类型过滤
  };
  
  // 安全扫描配置
  securityConfig: {
    enableScanner: boolean;
    scannerTypes: string[];
    fuzzerEnabled: boolean;
    customRules: SecurityRule[];
  };
  
  // 插件配置
  pluginConfig: {
    enabledPlugins: string[];
    pluginSettings: Record<string, any>;
    pluginPriorities: Record<string, number>;
  };
  
  // 界面配置
  uiConfig: {
    theme: 'light' | 'dark';
    language: string;
    columnSettings: Record<string, any>;
    viewSettings: Record<string, any>;
  };
}
```

#### 2.2.3 HTTP数据集合 (HTTPData)
```typescript
interface HTTPDataCollection {
  totalRequests: number;
  requests: RequestRecord[];
  sessions: SessionRecord[];
  
  // 统计信息
  statistics: {
    methodDistribution: Record<string, number>;
    statusCodeDistribution: Record<string, number>;
    contentTypeDistribution: Record<string, number>;
    hostDistribution: Record<string, number>;
    timeRange: {
      start: Date;
      end: Date;
    };
    totalSize: number;
    averageResponseTime: number;
  };
  
  // 索引信息
  indexes: {
    urlIndex: Record<string, string[]>;      // URL -> RequestIDs
    hostIndex: Record<string, string[]>;     // Host -> RequestIDs
    methodIndex: Record<string, string[]>;   // Method -> RequestIDs
    timeIndex: TimeIndexEntry[];             // 时间索引
  };
}

interface RequestRecord {
  id: string;
  timestamp: Date;
  method: string;
  url: string;
  headers: Record<string, string[]>;
  body: ArrayBuffer;
  responseCode: number;
  responseHeaders: Record<string, string[]>;
  responseBody: ArrayBuffer;
  duration: number;
  size: {
    requestSize: number;
    responseSize: number;
  };
  metadata: {
    sessionId?: string;
    tags: string[];
    notes: string;
    starred: boolean;
    analyzed: boolean;
  };
}
```

#### 2.2.4 WebSocket数据集合 (WSData)
```typescript
interface WSDataCollection {
  totalConnections: number;
  totalMessages: number;
  connections: WSConnection[];
  messages: WSMessage[];
  
  statistics: {
    connectionDuration: {
      average: number;
      max: number;
      min: number;
    };
    messageDistribution: {
      textMessages: number;
      binaryMessages: number;
      inbound: number;
      outbound: number;
    };
  };
}

interface WSConnection {
  id: string;
  url: string;
  startTime: Date;
  endTime?: Date;
  status: 'connected' | 'disconnected' | 'error';
  handshakeRequest: RequestRecord;
  handshakeResponse: ResponseRecord;
  messageCount: number;
  totalDataSize: number;
}

interface WSMessage {
  id: string;
  connectionId: string;
  timestamp: Date;
  direction: 'inbound' | 'outbound';
  type: 'text' | 'binary' | 'ping' | 'pong' | 'close';
  data: ArrayBuffer;
  size: number;
  metadata: {
    tags: string[];
    notes: string;
  };
}
```

#### 2.2.5 重放历史记录 (ReplayHistory)
```typescript
interface ReplayRecord {
  id: string;
  originalRequestId: string;
  replayType: 'single' | 'batch' | 'sequence';
  
  // 原始请求
  originalRequest: RequestRecord;
  
  // 修改后的请求
  modifiedRequest: RequestRecord;
  modifications: {
    headers?: Record<string, string>;
    body?: any;
    url?: string;
    method?: string;
  };
  
  // 重放结果
  response: ResponseRecord;
  result: {
    status: 'success' | 'failed' | 'timeout' | 'error';
    duration: number;
    errorMessage?: string;
  };
  
  // 对比分析
  comparison?: {
    statusCodeMatch: boolean;
    headersDiff: Record<string, any>;
    bodyDiff: any;
    sizeDiff: number;
    timeDiff: number;
  };
  
  // 元数据
  metadata: {
    timestamp: Date;
    operator: string;
    notes: string;
    tags: string[];
    testPurpose: string;
  };
}
```

## 3. 导入导出系统

### 3.1 支持的文件格式

#### 3.1.1 原生格式
- **.pproj**: 项目原生格式 (JSON + 可选压缩/加密)

#### 3.1.2 导入格式
- **.har**: HTTP Archive format
- **.pcap/.pcapng**: 网络包捕获文件
- **.json**: 通用JSON格式
- **.xml**: XML格式数据
- **.burp**: Burp Suite项目文件
- **.zap**: OWASP ZAP会话文件

#### 3.1.3 导出格式
- **.har**: HTTP Archive format
- **.json**: 通用JSON格式
- **.csv**: 表格数据格式
- **.xml**: XML格式
- **.pdf**: 报告格式 (仅统计信息)

### 3.2 格式处理器架构

```typescript
interface FormatHandler {
  // 基本信息
  getName(): string;
  getDescription(): string;
  getSupportedExtensions(): string[];
  getCapabilities(): FormatCapabilities;
  
  // 导入功能
  canImport(): boolean;
  validateImportFile(filePath: string): ValidationResult;
  importProject(filePath: string, options?: ImportOptions): Promise<ProjectData>;
  
  // 导出功能
  canExport(): boolean;
  validateExportData(project: Project): ValidationResult;
  exportProject(project: Project, filePath: string, options?: ExportOptions): Promise<void>;
  
  // 预览功能
  previewImport(filePath: string): Promise<ImportPreview>;
}

interface FormatCapabilities {
  supportsHttpData: boolean;
  supportsWebSocketData: boolean;
  supportsReplayHistory: boolean;
  supportsMetadata: boolean;
  supportsConfiguration: boolean;
  supportsPluginData: boolean;
}
```

### 3.3 HAR格式处理器

HAR (HTTP Archive) 是Web性能分析的标准格式，重点支持：

```typescript
class HARFormatHandler implements FormatHandler {
  getName(): string {
    return "HTTP Archive (HAR)";
  }
  
  getSupportedExtensions(): string[] {
    return [".har"];
  }
  
  async importProject(filePath: string, options?: ImportOptions): Promise<ProjectData> {
    const harContent = await this.readHARFile(filePath);
    const projectData = new ProjectData();
    
    // 转换基本信息
    projectData.metadata = this.convertMetadata(harContent);
    
    // 转换请求数据
    for (const entry of harContent.log.entries) {
      const request = this.convertHAREntry(entry);
      projectData.httpData.requests.push(request);
    }
    
    // 生成统计信息
    projectData.httpData.statistics = this.generateStatistics(projectData.httpData.requests);
    
    return projectData;
  }
  
  async exportProject(project: Project, filePath: string, options?: ExportOptions): Promise<void> {
    const harContent = {
      log: {
        version: "1.2",
        creator: {
          name: "Proxy Security Tool",
          version: "1.0.0"
        },
        pages: [],
        entries: []
      }
    };
    
    // 转换请求数据为HAR格式
    for (const request of project.httpData.requests) {
      const harEntry = this.convertToHAREntry(request);
      harContent.log.entries.push(harEntry);
    }
    
    await this.writeHARFile(filePath, harContent);
  }
}
```

### 3.4 PCAP格式处理器

支持从网络包文件导入HTTP/HTTPS流量：

```typescript
class PCAPFormatHandler implements FormatHandler {
  getName(): string {
    return "Network Packet Capture";
  }
  
  getSupportedExtensions(): string[] {
    return [".pcap", ".pcapng"];
  }
  
  async importProject(filePath: string, options?: ImportOptions): Promise<ProjectData> {
    const packets = await this.readPCAPFile(filePath);
    const projectData = new ProjectData();
    
    // HTTP流重组
    const httpStreams = this.reconstructHTTPStreams(packets);
    
    // 转换为请求记录
    for (const stream of httpStreams) {
      const request = this.convertStreamToRequest(stream);
      if (request) {
        projectData.httpData.requests.push(request);
      }
    }
    
    return projectData;
  }
  
  private reconstructHTTPStreams(packets: NetworkPacket[]): HTTPStream[] {
    // 实现TCP流重组和HTTP解析
    // 支持HTTP/1.1和HTTP/2协议
    // 处理TLS加密流量的元数据提取
  }
}
```

## 4. 项目管理器

### 4.1 项目管理器接口

```typescript
interface ProjectManager {
  // 项目生命周期
  createProject(config: ProjectCreationConfig): Promise<Project>;
  openProject(filePath: string): Promise<Project>;
  saveProject(project: Project, filePath?: string): Promise<void>;
  closeProject(project: Project): Promise<void>;
  
  // 项目操作
  duplicateProject(project: Project, newName: string): Promise<Project>;
  mergeProjects(projects: Project[], targetProject: Project): Promise<void>;
  splitProject(project: Project, filter: DataFilter): Promise<Project>;
  
  // 导入导出
  importProject(filePath: string, format?: string): Promise<Project>;
  exportProject(project: Project, filePath: string, format: string, options?: ExportOptions): Promise<void>;
  
  // 数据管理
  addHTTPData(project: Project, data: RequestRecord | RequestRecord[]): Promise<void>;
  addWebSocketData(project: Project, data: WSMessage | WSMessage[]): Promise<void>;
  addReplayRecord(project: Project, record: ReplayRecord): Promise<void>;
  
  // 查询和过滤
  queryData(project: Project, query: QueryOptions): Promise<QueryResult>;
  getStatistics(project: Project): Promise<ProjectStatistics>;
  
  // 最近项目管理
  getRecentProjects(): ProjectInfo[];
  addToRecentProjects(project: Project): void;
  removeFromRecentProjects(projectPath: string): void;
}
```

### 4.2 自动保存机制

```typescript
class AutoSaveManager {
  private saveInterval: number = 5 * 60 * 1000; // 5分钟快速保存
  private backupInterval: number = 30 * 60 * 1000; // 30分钟定时备份 (新增)
  private maxBackups: number = 10;
  private pendingChanges: Map<string, boolean> = new Map();
  
  startAutoSave(project: Project): void {
    // 快速自动保存 (5分钟间隔)
    const saveIntervalId = setInterval(async () => {
      if (this.pendingChanges.get(project.id)) {
        await this.saveProject(project);
        this.pendingChanges.set(project.id, false);
      }
    }, this.saveInterval);
    
    // 定时自动备份 (30分钟间隔) - 新增
    const backupIntervalId = setInterval(async () => {
      await this.createTimedBackup(project);
    }, this.backupInterval);
    
    project.autoSaveIntervalId = saveIntervalId;
    project.autoBackupIntervalId = backupIntervalId;
  }
  
  stopAutoSave(project: Project): void {
    if (project.autoSaveIntervalId) {
      clearInterval(project.autoSaveIntervalId);
      project.autoSaveIntervalId = undefined;
    }
    
    if (project.autoBackupIntervalId) {
      clearInterval(project.autoBackupIntervalId);
      project.autoBackupIntervalId = undefined;
    }
  }
  
  markAsChanged(project: Project): void {
    this.pendingChanges.set(project.id, true);
    project.metadata.updatedAt = new Date();
  }
  
  private async createBackup(project: Project): Promise<void> {
    const backupPath = this.generateBackupPath(project);
    await this.saveProjectToPath(project, backupPath);
    await this.cleanupOldBackups(project);
  }
  
  // 新增：定时备份功能
  private async createTimedBackup(project: Project): Promise<void> {
    const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
    const backupPath = this.generateTimedBackupPath(project, timestamp);
    
    try {
      await this.saveProjectToPath(project, backupPath, {
        compressed: true,
        metadata: {
          backupType: 'scheduled',
          timestamp: new Date(),
          projectVersion: project.metadata.version
        }
      });
      
      // 记录备份历史
      await this.recordBackupHistory(project, backupPath);
      
      // 清理过期备份
      await this.cleanupTimedBackups(project);
      
    } catch (error) {
      console.error('定时备份失败:', error);
      this.notifyBackupFailure(project, error);
    }
  }
  
  // 配置定时备份间隔
  setBackupInterval(intervalMinutes: number): void {
    this.backupInterval = intervalMinutes * 60 * 1000;
  }
  
  // 获取备份历史
  async getBackupHistory(project: Project): Promise<BackupRecord[]> {
    const backupDir = this.getBackupDirectory(project);
    const backupFiles = await this.listBackupFiles(backupDir);
    
    return backupFiles.map(file => ({
      filePath: file.path,
      timestamp: file.timestamp,
      size: file.size,
      type: file.metadata?.backupType || 'manual'
    }));
  }
}
```

## 5. 数据查询和索引

### 5.1 查询引擎

```typescript
interface QueryEngine {
  // 基础查询
  findByUrl(pattern: string): Promise<RequestRecord[]>;
  findByMethod(methods: string[]): Promise<RequestRecord[]>;
  findByStatusCode(codes: number[]): Promise<RequestRecord[]>;
  findByTimeRange(start: Date, end: Date): Promise<RequestRecord[]>;
  
  // 复合查询
  findByQuery(query: QueryExpression): Promise<QueryResult>;
  
  // 全文搜索
  searchInHeaders(keyword: string): Promise<RequestRecord[]>;
  searchInBody(keyword: string): Promise<RequestRecord[]>;
  
  // 统计查询
  getMethodDistribution(): Promise<Record<string, number>>;
  getStatusCodeDistribution(): Promise<Record<string, number>>;
  getHostDistribution(): Promise<Record<string, number>>;
}

interface QueryExpression {
  filters: QueryFilter[];
  sort?: SortOption[];
  limit?: number;
  offset?: number;
}

interface QueryFilter {
  field: string;
  operator: 'eq' | 'ne' | 'gt' | 'lt' | 'gte' | 'lte' | 'contains' | 'startsWith' | 'endsWith' | 'regex';
  value: any;
  logic?: 'AND' | 'OR';
}
```

### 5.2 索引系统

```typescript
class ProjectIndexManager {
  private indexes: Map<string, Map<string, Set<string>>> = new Map();
  
  buildIndexes(project: Project): void {
    this.buildUrlIndex(project.httpData.requests);
    this.buildHostIndex(project.httpData.requests);
    this.buildMethodIndex(project.httpData.requests);
    this.buildTimeIndex(project.httpData.requests);
    this.buildContentTypeIndex(project.httpData.requests);
  }
  
  private buildUrlIndex(requests: RequestRecord[]): void {
    const urlIndex = new Map<string, Set<string>>();
    
    for (const request of requests) {
      const url = new URL(request.url);
      const path = url.pathname;
      
      if (!urlIndex.has(path)) {
        urlIndex.set(path, new Set());
      }
      urlIndex.get(path)!.add(request.id);
    }
    
    this.indexes.set('url', urlIndex);
  }
  
  queryByIndex(indexName: string, key: string): Set<string> | undefined {
    const index = this.indexes.get(indexName);
    return index?.get(key);
  }
}
```

## 6. 项目模板系统

### 6.1 模板定义

```typescript
interface ProjectTemplate {
  id: string;
  name: string;
  description: string;
  category: string;
  icon: string;
  
  // 预设配置
  defaultConfig: ProjectConfig;
  
  // 预设数据
  sampleData?: {
    httpRequests?: RequestRecord[];
    wsMessages?: WSMessage[];
  };
  
  // 推荐插件
  recommendedPlugins: string[];
  
  // 模板变量
  variables: TemplateVariable[];
}

interface TemplateVariable {
  name: string;
  type: 'string' | 'number' | 'boolean' | 'url' | 'file';
  label: string;
  description: string;
  defaultValue?: any;
  required: boolean;
  validation?: ValidationRule;
}
```

### 6.2 内置模板

#### Web应用安全测试模板
```json
{
  "id": "web-security-test",
  "name": "Web应用安全测试",
  "description": "专门用于Web应用安全测试的项目模板",
  "category": "security",
  "defaultConfig": {
    "filterConfig": {
      "excludePatterns": ["/static/*", "*.css", "*.js", "*.png", "*.jpg"]
    },
    "securityConfig": {
      "enableScanner": true,
      "scannerTypes": ["sql-injection", "xss", "csrf"]
    },
    "pluginConfig": {
      "enabledPlugins": ["sql-detector", "xss-scanner", "sensitive-data-cleaner"]
    }
  },
  "recommendedPlugins": [
    "sql-detector",
    "xss-scanner", 
    "csrf-detector",
    "sensitive-data-cleaner"
  ]
}
```

#### API接口测试模板
```json
{
  "id": "api-testing",
  "name": "API接口测试",
  "description": "用于REST API接口测试和分析",
  "category": "api",
  "defaultConfig": {
    "filterConfig": {
      "includePatterns": ["/api/*"],
      "methodFilters": ["GET", "POST", "PUT", "DELETE"]
    }
  },
  "variables": [
    {
      "name": "apiBaseUrl",
      "type": "url",
      "label": "API基础URL",
      "required": true
    }
  ]
}
```

## 7. 性能优化

### 7.1 大数据处理

```typescript
class LargeDataManager {
  private readonly CHUNK_SIZE = 1000;
  private readonly MAX_MEMORY_USAGE = 512 * 1024 * 1024; // 512MB
  
  async loadProjectInChunks(filePath: string): Promise<Project> {
    const fileInfo = await this.getFileInfo(filePath);
    
    if (fileInfo.size > this.MAX_MEMORY_USAGE) {
      return this.loadLargeProject(filePath);
    } else {
      return this.loadNormalProject(filePath);
    }
  }
  
  private async loadLargeProject(filePath: string): Promise<Project> {
    // 流式读取大文件
    const stream = this.createReadStream(filePath);
    const project = new Project();
    
    let chunk: any[] = [];
    
    await this.processStream(stream, (item) => {
      chunk.push(item);
      
      if (chunk.length >= this.CHUNK_SIZE) {
        this.processChunk(project, chunk);
        chunk = [];
      }
    });
    
    // 处理最后一个chunk
    if (chunk.length > 0) {
      this.processChunk(project, chunk);
    }
    
    return project;
  }
}
```

### 7.2 增量保存

```typescript
class IncrementalSaveManager {
  private changeLog: Map<string, ChangeRecord[]> = new Map();
  
  trackChange(projectId: string, change: ChangeRecord): void {
    if (!this.changeLog.has(projectId)) {
      this.changeLog.set(projectId, []);
    }
    
    this.changeLog.get(projectId)!.push(change);
  }
  
  async saveIncrementally(project: Project): Promise<void> {
    const changes = this.changeLog.get(project.id) || [];
    
    if (changes.length === 0) {
      return; // 没有变更
    }
    
    // 只保存变更的部分
    const deltaFile = this.createDeltaFile(changes);
    await this.appendDeltaToProject(project.filePath, deltaFile);
    
    // 清除已保存的变更
    this.changeLog.set(project.id, []);
  }
}
```

## 8. 安全和隐私

### 8.1 数据加密

```typescript
class ProjectEncryption {
  async encryptProject(project: Project, password: string): Promise<EncryptedProject> {
    // 生成加密密钥
    const salt = this.generateSalt();
    const key = await this.deriveKey(password, salt);
    
    // 加密敏感数据
    const encryptedData = await this.encrypt(JSON.stringify(project), key);
    
    return {
      metadata: project.metadata,
      encryptedData,
      encryption: {
        algorithm: 'AES-256-GCM',
        keyDerivation: 'PBKDF2',
        salt: salt.toString('base64')
      }
    };
  }
  
  async decryptProject(encryptedProject: EncryptedProject, password: string): Promise<Project> {
    const salt = Buffer.from(encryptedProject.encryption.salt, 'base64');
    const key = await this.deriveKey(password, salt);
    
    const decryptedData = await this.decrypt(encryptedProject.encryptedData, key);
    return JSON.parse(decryptedData);
  }
}
```

### 8.2 敏感数据保护

```typescript
class SensitiveDataProtector {
  private sensitivePatterns = [
    /password\s*[:=]\s*['"]\w+['"]/gi,
    /token\s*[:=]\s*['"]\w+['"]/gi,
    /api[-_]?key\s*[:=]\s*['"]\w+['"]/gi,
    /authorization\s*:\s*bearer\s+\w+/gi
  ];
  
  protectSensitiveData(project: Project): Project {
    const protectedProject = { ...project };
    
    // 保护HTTP请求中的敏感数据
    protectedProject.httpData.requests = project.httpData.requests.map(request => ({
      ...request,
      headers: this.maskSensitiveHeaders(request.headers),
      body: this.maskSensitiveBody(request.body)
    }));
    
    return protectedProject;
  }
  
  private maskSensitiveHeaders(headers: Record<string, string[]>): Record<string, string[]> {
    const maskedHeaders = { ...headers };
    
    // 脱敏认证相关头部
    const sensitiveHeaders = ['authorization', 'cookie', 'x-api-key'];
    
    for (const header of sensitiveHeaders) {
      if (maskedHeaders[header]) {
        maskedHeaders[header] = ['***MASKED***'];
      }
    }
    
    return maskedHeaders;
  }
}
```

## 9. 最佳实践

### 9.1 项目组织建议

1. **按测试目标分类**: 为不同的测试目标创建独立项目
2. **定期清理**: 删除不需要的历史数据和临时文件
3. **标签使用**: 充分利用标签系统组织和查找项目
4. **备份策略**: 定期备份重要项目文件
5. **版本管理**: 在重要变更前创建项目副本

### 9.2 性能优化建议

1. **数据量控制**: 避免在单个项目中存储过多数据
2. **过滤器使用**: 合理配置过滤器减少不必要的数据
3. **索引维护**: 定期重建索引优化查询性能
4. **内存管理**: 关闭不使用的项目释放内存
5. **压缩存储**: 对大型项目启用压缩存储

### 9.3 安全建议

1. **敏感数据**: 启用敏感数据保护功能
2. **加密存储**: 对包含敏感信息的项目启用加密
3. **访问控制**: 限制项目文件的访问权限
4. **定期清理**: 清理临时文件和缓存数据
5. **审计日志**: 启用项目操作审计日志

## 10. 故障排除

### 10.1 常见问题

**项目文件损坏**
- 检查文件完整性和校验和
- 使用备份文件恢复
- 尝试部分数据恢复

**导入失败**
- 验证文件格式和版本兼容性
- 检查文件编码和结构
- 查看详细错误日志

**性能问题**
- 检查项目文件大小
- 优化查询条件
- 增加系统内存

**内存不足**
- 启用增量加载
- 清理不需要的数据
- 分割大型项目

### 10.2 恢复工具

提供专门的项目恢复工具：
- 文件修复工具
- 数据导出工具
- 格式转换工具
- 备份恢复工具