import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { DocumentChunkEntity } from './document-chunk.entity';
import { ChunksController } from './chunks.controller';
import { IngestionService } from './ingestion.service';
import { RetrievalService } from './retrieval.service';

/**
 * The retrieval-augmented layer: chunk + embed on write (IngestionService) and
 * vector search on read (RetrievalService). Both run within the request's
 * RLS-scoped transaction. ChunksController resolves a message's citations to
 * readable sources.
 */
@Module({
  imports: [TypeOrmModule.forFeature([DocumentChunkEntity])],
  controllers: [ChunksController],
  providers: [IngestionService, RetrievalService],
  exports: [IngestionService, RetrievalService],
})
export class RagModule {}
