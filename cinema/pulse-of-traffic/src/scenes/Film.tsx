import {makeScene2D} from '@motion-canvas/2d';
import {waitFor} from '@motion-canvas/core';
import {ThreeLayer} from '../film/ThreeLayer';
import {DURATION} from '../film/timeline';

export default makeScene2D(function* (view) {
  view.size([2560, 1080]);
  view.fill('#030408');
  view.add(<ThreeLayer />);
  yield* waitFor(DURATION);
});
