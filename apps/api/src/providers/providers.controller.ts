import { Controller, Get, Inject } from '@nestjs/common';
import { ApiBearerAuth, ApiOkResponse, ApiTags } from '@nestjs/swagger';
import type { ProviderRegistry } from '@goodspeed/ai';
import { PROVIDER_REGISTRY } from '../ai/ai.module';
import { ProviderKeysService } from '../provider-keys/provider-keys.service';
import { ProviderDto } from './dto/provider.dto';

/**
 * The provider catalog. Models come from each provider's listModels(), never
 * hardcoded in the frontend. `configured` reflects whether the user has a key, so
 * the UI can show all providers in settings but only configured ones for chat.
 */
@ApiTags('providers')
@ApiBearerAuth('supabase')
@Controller('providers')
export class ProvidersController {
  constructor(
    @Inject(PROVIDER_REGISTRY) private readonly registry: ProviderRegistry,
    private readonly keys: ProviderKeysService,
  ) {}

  @Get()
  @ApiOkResponse({ type: [ProviderDto] })
  async list(): Promise<ProviderDto[]> {
    const configured = new Set(await this.keys.listProviderIds());
    return this.registry.listAllProviders().map((provider) => ({
      id: provider.id,
      label: provider.label,
      configured: configured.has(provider.id),
      models: provider.models.map((model) => ({
        id: model.id,
        label: model.label,
        contextWindow: model.contextWindow,
      })),
    }));
  }
}
