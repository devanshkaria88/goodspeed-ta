import { Injectable, NotFoundException } from '@nestjs/common';
import { TransactionContextService } from '../database/transaction-context.service';
import { DocumentEntity } from './document.entity';
import type { CreateDocumentDto } from './dto/create-document.dto';
import type { UpdateDocumentDto } from './dto/update-document.dto';

/**
 * All reads/writes go through the request-scoped RLS manager, so isolation is
 * enforced by Postgres, not by manual `where user_id = ...` clauses. We still set
 * user_id on create to satisfy the policy's WITH CHECK.
 */
@Injectable()
export class DocumentsService {
  constructor(private readonly tx: TransactionContextService) {}

  private get repo() {
    return this.tx.manager.getRepository(DocumentEntity);
  }

  async create(userId: string, dto: CreateDocumentDto): Promise<DocumentEntity> {
    const document = this.repo.create({
      userId,
      title: dto.title,
      content: dto.content,
      tags: dto.tags ?? [],
    });
    return this.repo.save(document);
  }

  findAll(): Promise<DocumentEntity[]> {
    return this.repo.find({ order: { updatedAt: 'DESC' } });
  }

  async findOne(id: string): Promise<DocumentEntity> {
    const document = await this.repo.findOne({ where: { id } });
    if (!document) {
      // RLS hides other users' rows, so "not yours" also lands here as a 404.
      throw new NotFoundException('Document not found');
    }
    return document;
  }

  async update(id: string, dto: UpdateDocumentDto): Promise<DocumentEntity> {
    const document = await this.findOne(id);
    if (dto.title !== undefined) document.title = dto.title;
    if (dto.content !== undefined) document.content = dto.content;
    if (dto.tags !== undefined) document.tags = dto.tags;
    return this.repo.save(document);
  }

  async remove(id: string): Promise<void> {
    const document = await this.findOne(id);
    await this.repo.remove(document);
  }
}
