/**
 * Public id contract for user-defined providers.
 *
 * A custom provider's public id is the namespaced string `custom:<uuid>`, derived
 * from the row's server-generated uuid. The reserved prefix means it can never
 * collide with a built-in registry id (those are bare slugs like `openai`, `groq`,
 * `anthropic`), and the resolver routes purely on the prefix: present means look
 * up the custom_providers table, absent means the static registry. The uuid is
 * never reused, so a deleted provider's id can never be re-bound to a new one.
 */
export const CUSTOM_PROVIDER_PREFIX = 'custom:';

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function toPublicId(uuid: string): string {
  return `${CUSTOM_PROVIDER_PREFIX}${uuid}`;
}

export function isCustomProviderId(id: string): boolean {
  return id.startsWith(CUSTOM_PROVIDER_PREFIX);
}

/** Returns the uuid for a `custom:<uuid>` id, or null if it is not a well-formed custom id. */
export function parseCustomProviderUuid(id: string): string | null {
  if (!isCustomProviderId(id)) return null;
  const uuid = id.slice(CUSTOM_PROVIDER_PREFIX.length);
  return UUID_PATTERN.test(uuid) ? uuid : null;
}
