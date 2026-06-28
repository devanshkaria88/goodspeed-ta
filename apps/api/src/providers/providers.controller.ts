import { Controller, Get } from '@nestjs/common';
import { ApiBearerAuth, ApiOkResponse, ApiTags } from '@nestjs/swagger';
import { ProviderResolver } from '../custom-providers/provider-resolver.service';
import { ProviderDto } from './dto/provider.dto';

/**
 * The provider catalog: built-in providers plus the user's custom ones. Models come
 * from each provider's models, never hardcoded in the frontend. `configured`
 * reflects whether the provider is usable (a built-in with a stored key, or any
 * custom one), so the UI shows all in settings but only configured ones for chat.
 */
@ApiTags('providers')
@ApiBearerAuth('supabase')
@Controller('providers')
export class ProvidersController {
  constructor(private readonly resolver: ProviderResolver) {}

  @Get()
  @ApiOkResponse({ type: [ProviderDto] })
  async list(): Promise<ProviderDto[]> {
    return (await this.resolver.listDescriptors()).map((provider) => ({
      id: provider.id,
      label: provider.label,
      configured: provider.configured,
      isCustom: provider.isCustom,
      baseUrl: provider.baseUrl,
      models: provider.models.map((model) => ({
        id: model.id,
        label: model.label,
        contextWindow: model.contextWindow,
      })),
    }));
  }
}
