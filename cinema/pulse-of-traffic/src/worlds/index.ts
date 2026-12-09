import type {FilmWorld} from '../film/types';
import {createCityWorld} from './city';
import {createTunnelWorld} from './tunnel';
import {createMobileWorld} from './mobile';
import {createPrismWorld} from './prism';
import {createHammerWorld} from './hammer';
import {createWorkbenchWorld} from './workbench';
import {createReportsWorld} from './reports';
import {createMemoryWorld} from './memory';
import {createBrandWorld} from './brand';

const factories: Record<string, () => FilmWorld> = {
  pulse: createCityWorld,
  tunnel: createTunnelWorld,
  mobile: createMobileWorld,
  prism: createPrismWorld,
  hammer: createHammerWorld,
  workbench: createWorkbenchWorld,
  reports: createReportsWorld,
  memory: createMemoryWorld,
  brand: createBrandWorld,
};

export function createWorld(id: string): FilmWorld {
  const factory = factories[id];
  if (!factory) throw new Error(`Unknown world: ${id}`);
  return factory();
}
