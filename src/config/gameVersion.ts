import { version } from '../../package.json';

declare const __GAME_BUILD__: string;
export const GAME_VERSION = version;
export const GAME_BUILD = typeof __GAME_BUILD__ === 'string' ? __GAME_BUILD__ : 'dev';
export const GAME_RELEASE = { version: GAME_VERSION, build: GAME_BUILD };
