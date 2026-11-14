import { Entity, PrimaryGeneratedColumn, Column, Index, CreateDateColumn } from 'typeorm';
import { ProviderName } from '@kehindealade/nestjs-ng-payments';

export enum PayoutStatus {
  PENDING = 'PENDING',
  SUCCEEDED = 'SUCCEEDED',
  FAILED = 'FAILED',
  REVERSED = 'REVERSED',
}

@Entity('payouts')
export class Payout {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Index({ unique: true })
  @Column({ length: 64 })
  reference!: string;

  @Column('numeric', { precision: 14, scale: 2 })
  amount!: string;

  @Column({ type: 'varchar', length: 20 })
  provider!: ProviderName;

  @Column({ length: 40 })
  bank!: string;

  @Column({ length: 10 })
  accountNumber!: string;

  @Column({ length: 150 })
  accountName!: string;

  @Column({ type: 'enum', enum: PayoutStatus, enumName: 'payout_status', default: PayoutStatus.PENDING })
  status!: PayoutStatus;

  @Column({ type: 'varchar', length: 100, nullable: true })
  providerReference!: string | null;

  @Column({ type: 'text', nullable: true })
  note!: string | null;

  @CreateDateColumn({ type: 'timestamptz' })
  createdAt!: Date;
}
