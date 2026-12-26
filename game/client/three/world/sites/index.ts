import type { MapId } from '../../../../shared/data/map';
import type { Site } from '../site';
import { camp } from './camp';
import { city } from './city';
import { farm } from './farm';
import { hospital } from './hospital';
import { railyard } from './railyard';

export const sites: Record<MapId, Site> = { city, camp, farm, hospital, railyard };
