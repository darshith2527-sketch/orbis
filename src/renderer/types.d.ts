import type { OrbisApi } from '../preload/index';

declare global {
  interface Window {
    orbis: OrbisApi;
  }
}
