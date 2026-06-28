import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  Post,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiCreatedResponse,
  ApiNoContentResponse,
  ApiOkResponse,
  ApiTags,
} from '@nestjs/swagger';
import type { AuthUser } from '../auth/auth-user.interface';
import { CurrentUser } from '../auth/current-user.decorator';
import { CreateProviderKeyDto } from './dto/create-provider-key.dto';
import { ProviderKeyDto, toProviderKeyDto } from './dto/provider-key.dto';
import { ProviderKeysService } from './provider-keys.service';

@ApiTags('provider-keys')
@ApiBearerAuth('supabase')
@Controller('provider-keys')
export class ProviderKeysController {
  constructor(private readonly service: ProviderKeysService) {}

  @Post()
  @ApiCreatedResponse({ type: ProviderKeyDto })
  async create(
    @CurrentUser() user: AuthUser,
    @Body() dto: CreateProviderKeyDto,
  ): Promise<ProviderKeyDto> {
    return toProviderKeyDto(await this.service.upsert(user.id, dto.providerId, dto.apiKey));
  }

  @Get()
  @ApiOkResponse({ type: [ProviderKeyDto] })
  async list(): Promise<ProviderKeyDto[]> {
    return (await this.service.list()).map(toProviderKeyDto);
  }

  @Delete(':providerId')
  @HttpCode(204)
  @ApiNoContentResponse()
  async remove(@Param('providerId') providerId: string): Promise<void> {
    await this.service.remove(providerId);
  }
}
