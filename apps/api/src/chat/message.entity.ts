import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
} from 'typeorm';

/**
 * One turn in a conversation. `userId` is denormalized for RLS. Assistant turns
 * record the chunk ids that grounded them (for citations) and the token usage
 * (for the usage view). The FK to conversations cascades on delete.
 */
@Entity('messages')
export class MessageEntity {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Index()
  @Column('uuid')
  conversationId!: string;

  @Index()
  @Column('uuid')
  userId!: string;

  @Column('text')
  role!: 'user' | 'assistant';

  @Column('text')
  content!: string;

  @Column('uuid', { array: true, default: () => "'{}'::uuid[]" })
  retrievedChunkIds!: string[];

  @Column('int', { default: 0 })
  promptTokens!: number;

  @Column('int', { default: 0 })
  completionTokens!: number;

  @Column('int', { default: 0 })
  totalTokens!: number;

  @Column('text', { nullable: true })
  model!: string | null;

  @CreateDateColumn({ type: 'timestamptz' })
  createdAt!: Date;
}
