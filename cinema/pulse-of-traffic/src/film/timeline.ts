export const FPS = 60;
export const TOTAL_FRAMES = 6120;
export const DURATION = TOTAL_FRAMES / FPS;
export const SAMPLE_RATE = 48000;
export const TOTAL_SAMPLES = DURATION * SAMPLE_RATE;
export const CHUNK_FRAMES = 120;

export interface Shot {
  id: string;
  index: number;
  title: string;
  start: number;
  end: number;
  accent: string;
}

export const SHOTS: Shot[] = [
  {id: 'pulse', index: 0, title: '第一声脉冲', start: 0, end: 480, accent: '#e9bb68'},
  {id: 'tunnel', index: 1, title: '冻结一束请求', start: 480, end: 1200, accent: '#f0c777'},
  {id: 'mobile', index: 2, title: '手机星座', start: 1200, end: 1920, accent: '#6ee7e0'},
  {id: 'prism', index: 3, title: '权限棱镜', start: 1920, end: 2880, accent: '#d7b5ff'},
  {id: 'hammer', index: 4, title: '并发引擎', start: 2880, end: 3840, accent: '#ffbf69'},
  {id: 'workbench', index: 5, title: '同一报文，显式去向', start: 3840, end: 4680, accent: '#f0c777'},
  {id: 'reports', index: 6, title: '证据成为交付', start: 4680, end: 5280, accent: '#a7d8ff'},
  {id: 'memory', index: 7, title: '可携带的记忆核心', start: 5280, end: 5760, accent: '#e9bb68'},
  {id: 'brand', index: 8, title: '叮咚', start: 5760, end: 6120, accent: '#f6d58c'},
];

export function getShotAtFrame(frame: number): Shot {
  const safe = Math.max(0, Math.min(TOTAL_FRAMES - 1, Math.floor(frame)));
  return SHOTS.find(shot => safe >= shot.start && safe < shot.end) ?? SHOTS[8];
}

export function getChunkRange(chunk: number): [number, number] {
  const start = chunk * CHUNK_FRAMES;
  return [start, Math.min(start + CHUNK_FRAMES, TOTAL_FRAMES)];
}

export function validateTimeline(): string[] {
  const errors: string[] = [];
  if (SHOTS[0].start !== 0 || SHOTS[8].end !== TOTAL_FRAMES) errors.push('镜头边界未覆盖全片');
  SHOTS.forEach((shot, index) => {
    if (shot.index !== index) errors.push(`${shot.id} 索引不连续`);
    if (index > 0 && SHOTS[index - 1].end !== shot.start) errors.push(`${shot.id} 与前镜不连续`);
    if ((shot.end - shot.start) % CHUNK_FRAMES !== 0) errors.push(`${shot.id} 未按小节对齐`);
  });
  if (TOTAL_SAMPLES !== 4896000) errors.push('音频采样总数不匹配');
  return errors;
}
