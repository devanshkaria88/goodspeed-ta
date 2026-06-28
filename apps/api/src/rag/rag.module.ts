import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { DocumentChunkEntity } from './document-chunk.entity';
import { IngestionService } from './ingestion.service';
import { RetrievalService } from './retrieval.service';

/**
 * The retrieval-augmented layer: chunk + embed on write (IngestionService) and
 * vector search on read (RetrievalService). Both run within the request's
 * RLS-scoped transaction.
 */
@Module({
  imports: [TypeOrmModule.forFeature([DocumentChunkEntity])],
  providers: [IngestionService, RetrievalService],
  exports: [IngestionService, RetrievalService],
})
export class RagModule {}
