/**
 * The provider-neutral AI layer. Application code imports only the ports and the
 * registry from here, never a vendor SDK. Adapters live under `./providers` and
 * are registered in the registry. Fleshed out across phases 3 and 4.
 */
export * from '@goodspeed/types';
