import { Entity, PrimaryGeneratedColumn, Column, Index, CreateDateColumn } from 'typeorm';
import { ProviderName } from '@kehindealade/nestjs-ng-payments';

export enum OrderStatus {
  PENDING_PAYMENT = 'PENDING_PAYMENT',
  PAID = 'PAID',
  REFUNDED = 'REFUNDED',
}

@Entity('orders')
export class Order {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ length: 254 })
  email!: string;

  @Column('numeric', { precision: 14, scale: 2 })
  amount!: string;

  @Column({ type: 'varchar', length: 20 })
  provider!: ProviderName;

  @Index({ unique: true })
  @Column({ length: 64 })
  reference!: string;

  @Column({ type: 'enum', enum: OrderStatus, enumName: 'order_status', default: OrderStatus.PENDING_PAYMENT })
  status!: OrderStatus;

  @Column({ type: 'timestamptz', nullable: true })
  paidAt!: Date | null;

  @CreateDateColumn({ type: 'timestamptz' })
  createdAt!: Date;
}
