import type {PerspectiveCamera, Scene} from 'three';
import type {Shot} from './timeline';

export interface RenderProfile {
  name: 'draft' | 'preview' | 'final';
  width: number;
  height: number;
  fps: number;
  totalFrames: number;
}

export interface FrameContext {
  frame: number;
  time: number;
  shot: Shot;
  localFrame: number;
  localTime: number;
  duration: number;
  progress: number;
  width: number;
  height: number;
}

export interface FilmWorld {
  scene: Scene;
  camera: PerspectiveCamera;
  update(context: FrameContext): void;
  dispose(): void;
}

export interface PictureCue {
  at: number;
  kind: string;
  label: string;
}

export interface SoundCue {
  at: number;
  kind: 'bell' | 'pulse' | 'tick' | 'scan' | 'impact' | 'queue' | 'archive' | 'whoosh';
  note?: number;
  gain?: number;
  pan?: number;
}

export interface BridgeApi {
  renderFrame(frame: number): Promise<void>;
  getFilmInfo(): {width: number; height: number; fps: number; totalFrames: number};
}

declare global {
  interface Window {
    filmReady: boolean;
    renderFrame: BridgeApi['renderFrame'];
    getFilmInfo: BridgeApi['getFilmInfo'];
  }
}
