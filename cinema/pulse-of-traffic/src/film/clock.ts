import {FPS, getShotAtFrame} from './timeline';
import type {FrameContext, RenderProfile} from './types';

export function frameContext(frame: number, profile: RenderProfile): FrameContext {
  const safeFrame = Math.max(0, Math.min(profile.totalFrames - 1, Math.round(frame)));
  const shot = getShotAtFrame(safeFrame);
  const localFrame = safeFrame - shot.start;
  const frames = shot.end - shot.start;
  return {
    frame: safeFrame,
    time: safeFrame / FPS,
    shot,
    localFrame,
    localTime: localFrame / FPS,
    duration: frames / FPS,
    progress: localFrame / Math.max(1, frames - 1),
    width: profile.width,
    height: profile.height,
  };
}

export const PROFILES: Record<RenderProfile['name'], RenderProfile> = {
  draft: {name: 'draft', width: 960, height: 405, fps: FPS, totalFrames: 6120},
  preview: {name: 'preview', width: 1280, height: 540, fps: FPS, totalFrames: 6120},
  final: {name: 'final', width: 2560, height: 1080, fps: FPS, totalFrames: 6120},
};
