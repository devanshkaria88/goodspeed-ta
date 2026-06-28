import { ApiProperty } from '@nestjs/swagger';
import { ModelDto } from '../../providers/dto/provider.dto';
import { CustomProviderEntity } from '../custom-provider.entity';
import { toPublicId } from '../custom-provider-id';

/**
 * What the API returns about a custom provider. Deliberately omits the API key
 * (and its ciphertext); only `hasKey` signals whether one is stored.
 */
export class CustomProviderDto {
  @ApiProperty({ description: 'Public provider id (custom:<uuid>)' })
  id!: string;

  @ApiProperty()
  label!: string;

  @ApiProperty()
  baseUrl!: string;

  @ApiProperty({ type: [ModelDto] })
  models!: ModelDto[];

  @ApiProperty({ description: 'Whether an API key is stored for this endpoint' })
  hasKey!: boolean;

  @ApiProperty()
  createdAt!: string;

  @ApiProperty()
  updatedAt!: string;
}

export function toCustomProviderDto(entity: CustomProviderEntity): CustomProviderDto {
  return {
    id: toPublicId(entity.id),
    label: entity.label,
    baseUrl: entity.baseUrl,
    models: entity.models.map((model) => ({
      id: model.id,
      label: model.label,
      contextWindow: model.contextWindow,
    })),
    hasKey: Boolean(entity.encryptedKey),
    createdAt: entity.createdAt.toISOString(),
    updatedAt: entity.updatedAt.toISOString(),
  };
}
