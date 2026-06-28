import type { components } from '@goodspeed/api-client';

// Re-export generated contract types under friendly names. These are the ONLY
// source of API shapes in the web app; nothing is hand-typed.
export type DocumentDto = components['schemas']['DocumentDto'];
export type MeDto = components['schemas']['MeDto'];
