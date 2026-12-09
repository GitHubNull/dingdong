import type {FrameContext, RenderProfile, FilmWorld} from '../film/types';
import {createWorld} from '../worlds';
import {FilmRenderer} from './FilmRenderer';

export class ShotDirector {
  private renderer: FilmRenderer;
  private worlds = new Map<string, FilmWorld>();

  constructor(private profile: RenderProfile) {
    this.renderer = new FilmRenderer(profile);
  }

  get canvas() { return this.renderer.canvas; }

  render(context: FrameContext) {
    let world = this.worlds.get(context.shot.id);
    if (!world) {
      world = createWorld(context.shot.id);
      this.worlds.set(context.shot.id, world);
    }
    this.renderer.render(world, context);
    return this.renderer.canvas;
  }

  dispose() {
    this.worlds.forEach(world => world.dispose());
    this.worlds.clear();
    this.renderer.dispose();
  }
}
