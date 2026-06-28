import { Inject, Injectable } from '@nestjs/common';
import {
  OpenAICompatibleProvider,
  type LLMProvider,
  type ModelInfo,
  type ProviderRegistry,
} from '@goodspeed/ai';
import { PROVIDER_REGISTRY } from '../ai/ai.module';
import { ProviderKeysService } from '../provider-keys/provider-keys.service';
import { CustomProvidersService } from './custom-providers.service';
import { isCustomProviderId, toPublicId } from './custom-provider-id';

/** A provider as the UI and chat layer see it, built-in or custom. */
export interface ResolvedDescriptor {
  id: string;
  label: string;
  configured: boolean;
  isCustom: boolean;
  baseUrl?: string;
  models: ModelInfo[];
}

/**
 * The single seam where a provider id resolves to a live provider, regardless of
 * whether it is a built-in (static registry + a provider_keys key) or a custom
 * one (a per-user, RLS-scoped row reused through OpenAICompatibleProvider).
 *
 * Custom providers are NEVER registered into the process-global registry: that
 * would leak one user's providers to everyone and bypass RLS. Resolution stays a
 * per-request DB lookup, so application code (ChatService, the providers
 * controller) can stay oblivious to the distinction.
 */
@Injectable()
export class ProviderResolver {
  constructor(
    @Inject(PROVIDER_REGISTRY) private readonly registry: ProviderRegistry,
    private readonly providerKeys: ProviderKeysService,
    private readonly customProviders: CustomProvidersService,
  ) {}

  async getDescriptor(providerId: string): Promise<ResolvedDescriptor | null> {
    if (isCustomProviderId(providerId)) {
      const row = await this.customProviders.findByPublicId(providerId);
      if (!row) return null;
      return {
        id: toPublicId(row.id),
        label: row.label,
        configured: true,
        isCustom: true,
        baseUrl: row.baseUrl,
        models: row.models,
      };
    }

    const builtin = this.registry.listAllProviders().find((p) => p.id === providerId);
    if (!builtin) return null;
    const configured = (await this.providerKeys.listProviderIds()).includes(providerId);
    return { id: builtin.id, label: builtin.label, configured, isCustom: false, models: builtin.models };
  }

  /** Every provider available to the caller: all built-ins plus their custom ones. */
  async listDescriptors(): Promise<ResolvedDescriptor[]> {
    const configuredIds = new Set(await this.providerKeys.listProviderIds());
    const builtins: ResolvedDescriptor[] = this.registry.listAllProviders().map((p) => ({
      id: p.id,
      label: p.label,
      configured: configuredIds.has(p.id),
      isCustom: false,
      models: p.models,
    }));
    const customs: ResolvedDescriptor[] = (await this.customProviders.list()).map((row) => ({
      id: toPublicId(row.id),
      label: row.label,
      configured: true,
      isCustom: true,
      baseUrl: row.baseUrl,
      models: row.models,
    }));
    return [...builtins, ...customs];
  }

  /** Build a live provider for a turn, or null if it cannot be resolved (missing key / removed). */
  async resolveChatProvider(providerId: string): Promise<LLMProvider | null> {
    if (isCustomProviderId(providerId)) {
      const config = await this.customProviders.getConfig(providerId);
      if (!config) return null;
      const key = await this.customProviders.getDecryptedKey(providerId);
      return new OpenAICompatibleProvider(config, key ?? '');
    }

    if (!this.registry.isKnownProvider(providerId)) return null;
    const key = await this.providerKeys.getDecryptedKey(providerId);
    return key ? this.registry.resolveChatProvider(providerId, key) : null;
  }

  async findModel(providerId: string, modelId: string): Promise<ModelInfo | null> {
    return (await this.getDescriptor(providerId))?.models.find((m) => m.id === modelId) ?? null;
  }
}
