import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

/**
 * A user's document. `userId` (column user_id) is what RLS keys off: the policy
 * applied in the RLS migration restricts every row to `user_id = auth.uid()`.
 */
@Entity('documents')
export class DocumentEntity {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Index()
  @Column('uuid')
  userId!: string;

  @Column('text')
  title!: string;

  @Column('text')
  content!: string;

  @Column('text', { array: true, default: () => "'{}'::text[]" })
  tags!: string[];

  @CreateDateColumn({ type: 'timestamptz' })
  createdAt!: Date;

  @UpdateDateColumn({ type: 'timestamptz' })
  updatedAt!: Date;
}
