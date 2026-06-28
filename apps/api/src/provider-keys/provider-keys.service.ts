import { BadRequestException, Inject, Injectable, NotFoundException } from '@nestjs/common';
import type { ProviderKeyRecord, ProviderRegistry } from '@goodspeed/ai';
import { TransactionContextService } from '../database/transaction-context.service';
import { PROVIDER_REGISTRY } from '../ai/ai.module';
import { EncryptionService } from '../crypto/encryption.service';
import { ProviderKeyEntity } from './provider-key.entity';

/**
 * Stores and retrieves per-user provider keys. Plaintext keys are encrypted on
 * the way in and only ever decrypted server-side to make a provider call; they
 * are never exposed through a controller. All queries are RLS-scoped.
 */
@Injectable()
export class ProviderKeysService {
  constructor(
    private readonly tx: TransactionContextService,
    private readonly encryption: EncryptionService,
    @Inject(PROVIDER_REGISTRY) private readonly registry: ProviderRegistry,
  ) {}

  private get repo() {
    return this.tx.manager.getRepository(ProviderKeyEntity);
  }

  async upsert(userId: string, providerId: string, apiKey: string): Promise<ProviderKeyEntity> {
    if (!this.registry.isKnownProvider(providerId)) {
      throw new BadRequestException(`Unknown provider "${providerId}"`);
    }
    const encryptedKey = this.encryption.encrypt(apiKey);
    const existing = await this.repo.findOne({ where: { providerId } });
    if (existing) {
      existing.encryptedKey = encryptedKey;
      return this.repo.save(existing);
    }
    return this.repo.save(this.repo.create({ userId, providerId, encryptedKey }));
  }

  list(): Promise<ProviderKeyEntity[]> {
    return this.repo.find({ order: { providerId: 'ASC' } });
  }

  async listProviderIds(): Promise<string[]> {
    const rows = await this.repo.find({ select: { providerId: true } });
    return rows.map((row) => row.providerId);
  }

  /** Decrypted key for a single provider, or null if the user has none. */
  async getDecryptedKey(providerId: string): Promise<string | null> {
    const row = await this.repo.findOne({ where: { providerId } });
    return row ? this.encryption.decrypt(row.encryptedKey) : null;
  }

  /** All of the user's keys, decrypted, for registry resolution. */
  async getKeyRecords(): Promise<ProviderKeyRecord[]> {
    const rows = await this.repo.find();
    return rows.map((row) => ({
      providerId: row.providerId,
      apiKey: this.encryption.decrypt(row.encryptedKey),
    }));
  }

  async remove(providerId: string): Promise<void> {
    const row = await this.repo.findOne({ where: { providerId } });
    if (!row) throw new NotFoundException(`No key stored for provider "${providerId}"`);
    await this.repo.remove(row);
  }
}
