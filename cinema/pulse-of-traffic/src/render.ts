import {PlaybackBridge, profileFromLocation} from './film/PlaybackBridge';

async function start() {
  const profile = profileFromLocation();
  document.body.style.width = `${profile.width}px`;
  document.body.style.height = `${profile.height}px`;
  await Promise.all([
    document.fonts.load('400 32px "Noto CJK"', '叮咚流量之心权限测试'),
    document.fonts.load('700 32px "Noto CJK"', '让流量拥有心跳'),
    document.fonts.load('400 20px "Noto Mono CJK"', 'REQ-042'),
    document.fonts.load('400 32px "Noto Sans CJK SC"', '协议城市权限棱镜'),
    document.fonts.load('400 20px "Noto Sans Mono CJK SC"', 'HTTP/1.1'),
  ]);
  const bridge = new PlaybackBridge(profile);
  document.body.appendChild(bridge.canvas);
  window.renderFrame = async (frame: number) => { bridge.render(frame); };
  window.getFilmInfo = () => ({
    width: profile.width,
    height: profile.height,
    fps: profile.fps,
    totalFrames: profile.totalFrames,
  });
  bridge.render(0);
  window.filmReady = true;
}

start().catch(error => {
  console.error(error);
  document.body.dataset.error = error instanceof Error ? error.stack ?? error.message : String(error);
});
