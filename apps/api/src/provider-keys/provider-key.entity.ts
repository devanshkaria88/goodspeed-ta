import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  Unique,
  UpdateDateColumn,
} from 'typeorm';

/**
 * A user's API key for a chat provider, encrypted at rest. The plaintext key is
 * never stored and never leaves the server. One key per provider per user.
 */
@Entity('provider_keys')
@Unique('uq_provider_keys_user_provider', ['userId', 'providerId'])
export class ProviderKeyEntity {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Index()
  @Column('uuid')
  userId!: string;

  @Column('text')
  providerId!: string;

  /** base64(iv || authTag || ciphertext) from EncryptionService. */
  @Column('text')
  encryptedKey!: string;

  @CreateDateColumn({ type: 'timestamptz' })
  createdAt!: Date;

  @UpdateDateColumn({ type: 'timestamptz' })
  updatedAt!: Date;
}
