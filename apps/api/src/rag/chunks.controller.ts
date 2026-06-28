import { Body, Controller, Post } from '@nestjs/common';
import { ApiBearerAuth, ApiOkResponse, ApiTags } from '@nestjs/swagger';
import { RetrievalService } from './retrieval.service';
import { ResolveChunksDto, SourceDto } from './dto/source.dto';

@ApiTags('chunks')
@ApiBearerAuth('supabase')
@Controller('chunks')
export class ChunksController {
  constructor(private readonly retrieval: RetrievalService) {}

  // POST (not GET) so the id list travels in the body, not the URL.
  @Post('resolve')
  @ApiOkResponse({ type: [SourceDto] })
  resolve(@Body() dto: ResolveChunksDto): Promise<SourceDto[]> {
    return this.retrieval.resolveSources(dto.ids);
  }
}
