import {PROFILES, frameContext} from './clock';
import type {RenderProfile} from './types';
import {ShotDirector} from '../three/ShotDirector';
import {drawTextPass} from '../scenes/TextPass';
import {drawEvidenceMacro} from '../ui/EvidenceMacros';
import {drawTransitionPass} from '../scenes/TransitionPass';
import {drawQrPass} from '../ui/QrPass';

export class PlaybackBridge {
  readonly canvas: HTMLCanvasElement;
  private context: CanvasRenderingContext2D;
  private director: ShotDirector;

  constructor(private profile: RenderProfile) {
    this.canvas = document.createElement('canvas');
    this.canvas.id = 'film';
    this.canvas.width = profile.width;
    this.canvas.height = profile.height;
    this.context = this.canvas.getContext('2d', {alpha: false})!;
    this.director = new ShotDirector(profile);
  }

  render(frame: number) {
    const context = frameContext(frame, this.profile);
    const layer = this.director.render(context);
    this.context.setTransform(1, 0, 0, 1, 0, 0);
    this.context.globalAlpha = 1;
    this.context.globalCompositeOperation = 'source-over';
    this.context.drawImage(layer, 0, 0, this.profile.width, this.profile.height);
    drawTransitionPass(this.context, context);
    drawQrPass(this.context, context);
    drawEvidenceMacro(this.context, context);
    drawTextPass(this.context, context);
    return this.canvas;
  }

  dispose() { this.director.dispose(); }
}

export function profileFromLocation(): RenderProfile {
  const params = new URLSearchParams(location.search);
  const name = params.get('profile');
  const base = PROFILES[name === 'draft' || name === 'final' ? name : 'preview'];
  const requestedWidth = Number(params.get('width'));
  const requestedHeight = Number(params.get('height'));
  const width = Number.isSafeInteger(requestedWidth) && requestedWidth > 0 ? requestedWidth : base.width;
  const height = Number.isSafeInteger(requestedHeight) && requestedHeight > 0 ? requestedHeight : base.height;
  return {...base, width, height};
}
