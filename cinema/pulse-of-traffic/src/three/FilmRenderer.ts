import * as THREE from 'three';
import type {FilmWorld, FrameContext, RenderProfile} from '../film/types';
import {PostPipeline} from './PostPipeline';

export class FilmRenderer {
  readonly canvas: HTMLCanvasElement;
  private renderer: THREE.WebGLRenderer;
  private post: PostPipeline;

  constructor(profile: RenderProfile) {
    this.canvas = document.createElement('canvas');
    this.canvas.width = profile.width;
    this.canvas.height = profile.height;
    this.renderer = new THREE.WebGLRenderer({
      canvas: this.canvas,
      antialias: true,
      alpha: false,
      preserveDrawingBuffer: true,
      powerPreference: 'high-performance',
      stencil: false,
    });
    this.renderer.setPixelRatio(1);
    this.renderer.setSize(profile.width, profile.height, false);
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.16;
    this.renderer.setClearColor('#030408', 1);
    this.post = new PostPipeline(this.renderer, profile.width, profile.height);
  }

  render(world: FilmWorld, context: FrameContext) {
    world.camera.aspect = context.width / context.height;
    world.camera.updateProjectionMatrix();
    world.update(context);
    this.post.render(world, context);
  }

  dispose() {
    this.post.dispose();
    this.renderer.dispose();
    this.renderer.forceContextLoss();
  }
}
