import {Node, useScene2D} from '@motion-canvas/2d';
import {PlaybackBridge} from './PlaybackBridge';
import {PROFILES} from './clock';

export class ThreeLayer extends Node {
  private bridge = new PlaybackBridge(PROFILES.final);

  protected draw(context: CanvasRenderingContext2D): void {
    const frame = useScene2D().playback.frame;
    const canvas = this.bridge.render(frame);
    context.drawImage(canvas, -1280, -540, 2560, 1080);
  }

  dispose() {
    this.bridge.dispose();
    super.dispose();
  }
}
