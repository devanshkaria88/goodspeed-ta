import type { components } from '@goodspeed/api-client';

// Re-export generated contract types under friendly names. These are the ONLY
// source of API shapes in the web app; nothing is hand-typed.
export type DocumentDto = components['schemas']['DocumentDto'];
export type MeDto = components['schemas']['MeDto'];

export type ProviderDto = components['schemas']['ProviderDto'];
export type ModelDto = components['schemas']['ModelDto'];
export type ProviderKeyDto = components['schemas']['ProviderKeyDto'];
export type ProviderId = components['schemas']['CreateProviderKeyDto']['providerId'];

export type ConversationDto = components['schemas']['ConversationDto'];
export type ConversationDetailDto = components['schemas']['ConversationDetailDto'];
export type MessageDto = components['schemas']['MessageDto'];
export type TokenUsageDto = components['schemas']['TokenUsageDto'];
