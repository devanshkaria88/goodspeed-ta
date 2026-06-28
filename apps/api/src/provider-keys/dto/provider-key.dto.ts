import { ApiProperty } from '@nestjs/swagger';
import type { ProviderKeyEntity } from '../provider-key.entity';

/** What the API returns about a stored key. Deliberately omits the key itself. */
export class ProviderKeyDto {
  @ApiProperty()
  providerId!: string;

  @ApiProperty()
  createdAt!: string;

  @ApiProperty()
  updatedAt!: string;
}

export function toProviderKeyDto(entity: ProviderKeyEntity): ProviderKeyDto {
  return {
    providerId: entity.providerId,
    createdAt: entity.createdAt.toISOString(),
    updatedAt: entity.updatedAt.toISOString(),
  };
}
