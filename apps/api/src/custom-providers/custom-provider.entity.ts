import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  Unique,
  UpdateDateColumn,
} from 'typeorm';
import type { ModelInfo } from '@goodspeed/types';

/**
 * A user-defined OpenAI-compatible provider: a base URL, the models it serves, and
 * an optional API key encrypted at rest. The key lives here rather than in
 * provider_keys, so it is deleted atomically with the provider and the
 * provider_keys registry-validation guard stays intact for built-in providers.
 *
 * The public id used everywhere else (conversations, the dropdowns) is
 * `custom:<id>`, derived from this uuid. See custom-provider-id.ts.
 */
@Entity('custom_providers')
@Unique('uq_custom_providers_user_label', ['userId', 'label'])
export class CustomProviderEntity {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Index()
  @Column('uuid')
  userId!: string;

  @Column('text')
  label!: string;

  /** OpenAI-compatible base URL, e.g. http://localhost:11434/v1 */
  @Column('text')
  baseUrl!: string;

  /** The models this endpoint serves: [{ id, label, contextWindow }]. */
  @Column('jsonb')
  models!: ModelInfo[];

  /** base64(iv || authTag || ciphertext) from EncryptionService. Null for keyless endpoints. */
  @Column('text', { nullable: true })
  encryptedKey!: string | null;

  @CreateDateColumn({ type: 'timestamptz' })
  createdAt!: Date;

  @UpdateDateColumn({ type: 'timestamptz' })
  updatedAt!: Date;
}
