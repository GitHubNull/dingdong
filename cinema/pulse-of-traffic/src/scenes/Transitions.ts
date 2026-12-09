import {clamp, smooth} from '../film/easing';

export function shotFade(localTime: number, duration: number, fadeIn = .25, fadeOut = .4) {
  return clamp(Math.min(smooth(localTime / fadeIn), smooth((duration - localTime) / fadeOut)));
}

export function easeCamera(progress: number) {
  return progress < .5 ? 2 * progress * progress : 1 - Math.pow(-2 * progress + 2, 3) / 2;
}
