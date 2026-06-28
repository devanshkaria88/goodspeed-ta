import { Body, Controller, Delete, Get, HttpCode, Param, Post } from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiCreatedResponse,
  ApiNoContentResponse,
  ApiOkResponse,
  ApiTags,
} from '@nestjs/swagger';
import type { AuthUser } from '../auth/auth-user.interface';
import { CurrentUser } from '../auth/current-user.decorator';
import { CustomProvidersService } from './custom-providers.service';
import { CreateCustomProviderDto } from './dto/create-custom-provider.dto';
import { CustomProviderDto, toCustomProviderDto } from './dto/custom-provider.dto';

/**
 * Manage user-defined OpenAI-compatible providers. The key is encrypted at rest
 * and never returned; responses only signal whether one is stored.
 */
@ApiTags('custom-providers')
@ApiBearerAuth('supabase')
@Controller('custom-providers')
export class CustomProvidersController {
  constructor(private readonly service: CustomProvidersService) {}

  @Post()
  @ApiCreatedResponse({ type: CustomProviderDto })
  async create(
    @CurrentUser() user: AuthUser,
    @Body() dto: CreateCustomProviderDto,
  ): Promise<CustomProviderDto> {
    return toCustomProviderDto(await this.service.create(user.id, dto));
  }

  @Get()
  @ApiOkResponse({ type: [CustomProviderDto] })
  async list(): Promise<CustomProviderDto[]> {
    return (await this.service.list()).map(toCustomProviderDto);
  }

  @Delete(':providerId')
  @HttpCode(204)
  @ApiNoContentResponse()
  async remove(@Param('providerId') providerId: string): Promise<void> {
    await this.service.remove(providerId);
  }
}
