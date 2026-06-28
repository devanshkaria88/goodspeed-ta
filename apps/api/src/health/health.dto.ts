import { ApiProperty } from '@nestjs/swagger';

export class HealthResponseDto {
  @ApiProperty({ example: 'ok', description: 'Overall API status.' })
  status!: 'ok';

  @ApiProperty({
    enum: ['up', 'down'],
    example: 'up',
    description: 'Whether the database answered a probe query.',
  })
  db!: 'up' | 'down';

  @ApiProperty({ example: '2026-06-28T12:00:00.000Z', description: 'Server time (ISO 8601).' })
  timestamp!: string;
}
