export const DEMO = {
  requestId: 'REQ-042',
  method: 'GET',
  path: '/api/orders/42',
  host: 'shop.demo.test',
  authorization: 'Bearer ••••••••',
  roles: ['基准角色', '同级角色', '低权限角色', '匿名'],
  qr: 'dingdong-proxy://v1/connect?h=192.0.2.10&p=8888&ca=http://192.0.2.10:17890/ca.crt&fp=80:00:EC:07:67:91:E5:8F:66:6C:F5:FA:55:18:D1:2F:80:00:EC:07:67:91:E5:8F:66:6C:F5:FA:55:18:D1:2F&n=%E6%9C%88%E8%A7%81%C2%B7A1',
  mobileSteps: ['VpnService', 'mihomo', 'sing_tun / gVisor', 'HTTP CONNECT', '桌面代理'],
  authzLayers: ['空 Body 专项', '活跃规则组', '相似度兜底'],
  hammerScript: ['func Attack() {', '  hammer.SetPipeline(8)', '  hammer.Queue(req, callback)', '}'],
  projectLayers: ['project.yaml', 'config/*.yaml', 'state/repeater.yaml', 'data/dingdong.db'],
  tools: ['重放', '攻击', 'Mock', '并发', '权限', '比较', '编解码'],
};
