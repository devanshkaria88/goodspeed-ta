import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { QueryFailedError } from 'typeorm';
import type { ModelInfo } from '@goodspeed/types';
import type { OpenAICompatibleConfig } from '@goodspeed/ai';
import { TransactionContextService } from '../database/transaction-context.service';
import { EncryptionService } from '../crypto/encryption.service';
import { CustomProviderEntity } from './custom-provider.entity';
import { parseCustomProviderUuid, toPublicId } from './custom-provider-id';
import type { CreateCustomProviderDto } from './dto/create-custom-provider.dto';

/** Context window assumed when a custom model does not declare one. */
const DEFAULT_CONTEXT_WINDOW = 128_000;

/**
 * Stores and resolves a user's custom OpenAI-compatible providers. The API key is
 * encrypted on the way in and only ever decrypted server-side to make a call; it
 * is never exposed through a controller. All queries are RLS-scoped, so a user
 * only ever sees their own providers.
 */
@Injectable()
export class CustomProvidersService {
  constructor(
    private readonly tx: TransactionContextService,
    private readonly encryption: EncryptionService,
  ) {}

  private get repo() {
    return this.tx.manager.getRepository(CustomProviderEntity);
  }

  async create(userId: string, dto: CreateCustomProviderDto): Promise<CustomProviderEntity> {
    const key = dto.apiKey?.trim();
    try {
      return await this.repo.save(
        this.repo.create({
          userId,
          label: dto.label.trim(),
          baseUrl: dto.baseUrl.trim(),
          models: normalizeModels(dto.models),
          encryptedKey: key ? this.encryption.encrypt(key) : null,
        }),
      );
    } catch (error) {
      // uq_custom_providers_user_label: same name twice is a user mistake, 409 not 500.
      if (isUniqueViolation(error)) {
        throw new ConflictException('You already have a provider with that name');
      }
      throw error;
    }
  }

  list(): Promise<CustomProviderEntity[]> {
    return this.repo.find({ order: { createdAt: 'DESC' } });
  }

  /** Look up by public id (custom:<uuid>); null if not a custom id or not the caller's. */
  async findByPublicId(publicId: string): Promise<CustomProviderEntity | null> {
    const uuid = parseCustomProviderUuid(publicId);
    if (!uuid) return null;
    return this.repo.findOne({ where: { id: uuid } });
  }

  /** Map a stored provider to a runtime OpenAI-compatible config (no secret). */
  async getConfig(publicId: string): Promise<OpenAICompatibleConfig | null> {
    const row = await this.findByPublicId(publicId);
    if (!row) return null;
    return {
      id: toPublicId(row.id),
      label: row.label,
      baseURL: row.baseUrl,
      models: row.models,
      apiKeyRequired: Boolean(row.encryptedKey),
    };
  }

  /** Decrypted key for an outbound call, or null for a keyless endpoint. */
  async getDecryptedKey(publicId: string): Promise<string | null> {
    const row = await this.findByPublicId(publicId);
    return row?.encryptedKey ? this.encryption.decrypt(row.encryptedKey) : null;
  }

  async remove(publicId: string): Promise<void> {
    const row = await this.findByPublicId(publicId);
    if (!row) throw new NotFoundException('Custom provider not found');
    await this.repo.remove(row);
  }
}

/** Postgres unique_violation (SQLSTATE 23505) surfaced through TypeORM. */
function isUniqueViolation(error: unknown): boolean {
  return (
    error instanceof QueryFailedError &&
    (error.driverError as { code?: string } | undefined)?.code === '23505'
  );
}

/** Dedupe by model id, fill in defaults, and keep order. */
function normalizeModels(models: Array<{ id: string; label?: string; contextWindow?: number }>): ModelInfo[] {
  const seen = new Set<string>();
  const result: ModelInfo[] = [];
  for (const model of models) {
    const id = model.id.trim();
    if (!id || seen.has(id)) continue;
    seen.add(id);
    result.push({
      id,
      label: model.label?.trim() || id,
      contextWindow: model.contextWindow ?? DEFAULT_CONTEXT_WINDOW,
    });
  }
  return result;
}
