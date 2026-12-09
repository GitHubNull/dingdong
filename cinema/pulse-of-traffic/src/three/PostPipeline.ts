import * as THREE from 'three';
import {EffectComposer} from 'three/examples/jsm/postprocessing/EffectComposer.js';
import {RenderPass} from 'three/examples/jsm/postprocessing/RenderPass.js';
import {UnrealBloomPass} from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import {ShaderPass} from 'three/examples/jsm/postprocessing/ShaderPass.js';
import {OutputPass} from 'three/examples/jsm/postprocessing/OutputPass.js';
import type {FrameContext, FilmWorld} from '../film/types';

const CinematicShader = {
  uniforms: {
    tDiffuse: {value: null},
    uTime: {value: 0},
    uResolution: {value: new THREE.Vector2(2560, 1080)},
    uGrain: {value: 0.026},
    uDof: {value: 0.7},
  },
  vertexShader: `varying vec2 vUv; void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
  fragmentShader: `
    uniform sampler2D tDiffuse; uniform float uTime; uniform vec2 uResolution; uniform float uGrain; uniform float uDof;
    varying vec2 vUv;
    float hash(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
    void main(){
      vec2 uv=vUv; vec2 p=uv-.5; float r=length(p*vec2(uResolution.x/uResolution.y,1.));
      vec2 ca=p*.0018*smoothstep(.1,.8,r);
      float red=texture2D(tDiffuse,uv+ca).r;
      float green=texture2D(tDiffuse,uv).g;
      float blue=texture2D(tDiffuse,uv-ca).b;
      vec3 col=vec3(red,green,blue);
      vec2 dir=normalize(p+vec2(.0001))*smoothstep(.2,.9,r)*.004*uDof;
      vec3 soft=texture2D(tDiffuse,uv+dir).rgb+texture2D(tDiffuse,uv-dir).rgb;
      soft+=texture2D(tDiffuse,uv+vec2(-dir.y,dir.x)).rgb+texture2D(tDiffuse,uv+vec2(dir.y,-dir.x)).rgb;
      col=mix(col,soft*.25,smoothstep(.28,.85,r)*.58*uDof);
      col*=1.-smoothstep(.35,.9,r)*.43;
      col=mix(col,col*vec3(1.035,1.0,.965),.55);
      float grain=(hash(gl_FragCoord.xy+fract(uTime)*173.)-.5)*uGrain;
      col+=grain*(.3+.7*(1.-dot(col,vec3(.2126,.7152,.0722))));
      gl_FragColor=vec4(col,1.);
    }`,
};

export class PostPipeline {
  private composer: EffectComposer;
  private renderPass: RenderPass;
  private bloom: UnrealBloomPass;
  private grade: ShaderPass;

  constructor(private renderer: THREE.WebGLRenderer, width: number, height: number) {
    this.composer = new EffectComposer(renderer);
    this.composer.setPixelRatio(1);
    this.renderPass = new RenderPass(new THREE.Scene(), new THREE.PerspectiveCamera());
    this.bloom = new UnrealBloomPass(new THREE.Vector2(width / 2, height / 2), 0.78, 0.58, 0.71);
    this.grade = new ShaderPass(CinematicShader);
    this.composer.addPass(this.renderPass);
    this.composer.addPass(this.bloom);
    this.composer.addPass(this.grade);
    this.composer.addPass(new OutputPass());
    this.resize(width, height);
  }

  resize(width: number, height: number) {
    this.composer.setSize(width, height);
    this.grade.uniforms.uResolution.value.set(width, height);
  }

  render(world: FilmWorld, context: FrameContext) {
    this.renderPass.scene = world.scene;
    this.renderPass.camera = world.camera;
    this.grade.uniforms.uTime.value = context.time;
    this.grade.uniforms.uDof.value = context.shot.id === 'tunnel' ? 1 : context.shot.id === 'brand' ? 0.35 : 0.7;
    this.bloom.strength = context.shot.id === 'hammer' ? 0.36 : context.shot.id === 'prism' ? 0.32 : context.shot.id === 'memory' ? 0.52 : context.shot.id === 'brand' ? 0.82 : 0.72;
    const exposures: Record<string, number> = {pulse: 1.35, tunnel: 1.02, mobile: 1.08, prism: .72, hammer: .72, workbench: 1.16, reports: 1.12, memory: .94, brand: 1.08};
    this.renderer.toneMappingExposure = exposures[context.shot.id] ?? 1.1;
    this.renderer.info.reset();
    this.composer.render();
  }

  dispose() {
    this.composer.dispose();
    this.bloom.dispose();
    this.grade.dispose();
  }
}
