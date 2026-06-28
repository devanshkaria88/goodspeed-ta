import { ApiProperty } from '@nestjs/swagger';
import { IsIn, IsNotEmpty, IsString } from 'class-validator';
import { PROVIDER_IDS, type ProviderId } from '@goodspeed/types';

export class CreateProviderKeyDto {
  @ApiProperty({ enum: PROVIDER_IDS, description: 'Chat provider this key belongs to' })
  @IsIn(PROVIDER_IDS)
  providerId!: ProviderId;

  @ApiProperty({ description: 'The provider API key. Stored encrypted, never returned.' })
  @IsString()
  @IsNotEmpty()
  apiKey!: string;
}
