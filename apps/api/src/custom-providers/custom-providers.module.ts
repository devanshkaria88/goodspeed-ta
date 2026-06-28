import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ProviderKeysModule } from '../provider-keys/provider-keys.module';
import { CustomProviderEntity } from './custom-provider.entity';
import { CustomProvidersController } from './custom-providers.controller';
import { CustomProvidersService } from './custom-providers.service';
import { ProviderResolver } from './provider-resolver.service';

/**
 * Owns the custom_providers table and the unified ProviderResolver. EncryptionService
 * (CryptoModule), TransactionContextService (DatabaseModule), and PROVIDER_REGISTRY
 * (AiModule) are all global, so only ProviderKeysModule needs importing for the
 * resolver's built-in key lookups. Exports ProviderResolver for chat and the
 * providers controller, and CustomProvidersService for completeness.
 */
@Module({
  imports: [TypeOrmModule.forFeature([CustomProviderEntity]), ProviderKeysModule],
  controllers: [CustomProvidersController],
  providers: [CustomProvidersService, ProviderResolver],
  exports: [CustomProvidersService, ProviderResolver],
})
export class CustomProvidersModule {}
