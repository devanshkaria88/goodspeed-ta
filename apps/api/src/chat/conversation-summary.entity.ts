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
 * A running summary of the oldest turns in a conversation, so context-window
 * compaction is computed once and reused rather than recomputed every turn.
 * `coveredMessageCount` is how many of the conversation's oldest messages have
 * already been folded into this summary. One summary per conversation.
 */
@Entity('conversation_summaries')
@Unique('uq_conversation_summaries_conversation', ['conversationId'])
export class ConversationSummaryEntity {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Index()
  @Column('uuid')
  conversationId!: string;

  @Index()
  @Column('uuid')
  userId!: string;

  @Column('text')
  summary!: string;

  @Column('int', { default: 0 })
  coveredMessageCount!: number;

  @Column('int', { default: 0 })
  tokenCount!: number;

  @CreateDateColumn({ type: 'timestamptz' })
  createdAt!: Date;

  @UpdateDateColumn({ type: 'timestamptz' })
  updatedAt!: Date;
}
