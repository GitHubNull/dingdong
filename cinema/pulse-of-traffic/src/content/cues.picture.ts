import type {PictureCue} from '../film/types';

export const PICTURE_CUES: PictureCue[] = [
  {at: 1, kind: 'pulse', label: '第一束心跳'},
  {at: 10, kind: 'freeze', label: '拦截冻结'},
  {at: 14, kind: 'modify', label: '修改 Header'},
  {at: 17.5, kind: 'forward', label: '显式 Forward'},
  {at: 20, kind: 'qr', label: '扫码连接'},
  {at: 26, kind: 'ca', label: 'CA 指纹校验'},
  {at: 30, kind: 'connect', label: 'HTTP CONNECT'},
  {at: 34, kind: 'layer', label: '空 Body 专项'},
  {at: 38, kind: 'layer', label: '活跃规则组'},
  {at: 42, kind: 'layer', label: '相似度兜底'},
  {at: 46, kind: 'verdict', label: '四态结果'},
  {at: 48, kind: 'engine', label: 'Rust 引擎启动'},
  {at: 54, kind: 'pipeline', label: 'HTTP/1.1 管道'},
  {at: 64, kind: 'send', label: '显式 Send to'},
  {at: 78, kind: 'report', label: 'HTML / Markdown'},
  {at: 88, kind: 'archive', label: '.ddproj'},
  {at: 90, kind: 'checksum', label: 'SHA-256'},
  {at: 93, kind: 'restore', label: '备份与恢复'},
  {at: 96, kind: 'brand', label: '叮咚'},
];
