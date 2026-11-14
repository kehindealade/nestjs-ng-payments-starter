import {
  BadRequestException, Injectable, NotFoundException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, Repository } from 'typeorm';
import { randomUUID } from 'crypto';
import {
  OnPaymentEvent, Payment, PaymentEvent, PaymentsService, toKobo, toNaira,
} from '@kehindealade/nestjs-ng-payments';
import { Order, OrderStatus } from './order.entity';
import { OrderEvent } from './order-event.entity';
import { CreateOrderDto } from './dto/create-order.dto';

@Injectable()
export class OrdersService {
  constructor(
    @InjectRepository(Order) private readonly orders: Repository<Order>,
    private readonly dataSource: DataSource,
    private readonly payments: PaymentsService,
    private readonly config: ConfigService,
  ) {}

  async create(dto: CreateOrderDto) {
    const order = await this.orders.save(this.orders.create({
      email: dto.email,
      amount: toNaira(toKobo(dto.amount)),
      provider: dto.provider ?? 'PAYSTACK',
      reference: `ord_${randomUUID().replace(/-/g, '')}`,
      status: OrderStatus.PENDING_PAYMENT,
      paidAt: null,
    }));

    const payment = await this.payments.initializePayment({
      provider: order.provider,
      email: order.email,
      amount: toKobo(order.amount),
      reference: order.reference,
      callbackUrl: this.config.get<string>('PAYMENT_CALLBACK_URL', 'http://localhost:3000/orders/callback'),
      metadata: { orderId: order.id },
    });
    return { ...order, checkoutUrl: payment.checkoutUrl };
  }

  async findOne(id: string) {
    const order = await this.orders.findOneBy({ id });
    if (!order) throw new NotFoundException('Order not found');
    return order;
  }

  async confirm(reference: string) {
    const order = await this.orders.findOneBy({ reference });
    if (!order) throw new NotFoundException('Order not found');
    return this.markPaid(reference, await this.payments.verifyPayment(reference, order.provider));
  }

  @OnPaymentEvent('charge.succeeded')
  async paid(event: PaymentEvent) {
    if (event.reference && event.payment) await this.markPaid(event.reference, event.payment);
  }

  async refund(id: string) {
    return this.dataSource.transaction(async (manager) => {
      const order = await manager.findOne(Order, { where: { id }, lock: { mode: 'pessimistic_write' } });
      if (!order) throw new NotFoundException('Order not found');
      if (order.status !== OrderStatus.PAID) throw new BadRequestException('Only paid orders can be refunded');

      const refund = await this.payments.refund({ provider: order.provider, reference: order.reference });
      order.status = OrderStatus.REFUNDED;
      await manager.save(Order, order);
      await manager.save(OrderEvent, manager.create(OrderEvent, {
        orderId: order.id, action: 'REFUNDED',
        metaData: { refundId: refund.id, amount: toNaira(refund.amount), status: refund.status },
      }));
      return order;
    });
  }

  private async markPaid(reference: string, payment: Payment) {
    return this.dataSource.transaction(async (manager) => {
      const order = await manager.findOne(Order, { where: { reference }, lock: { mode: 'pessimistic_write' } });
      if (!order || order.status !== OrderStatus.PENDING_PAYMENT || payment.status !== 'SUCCEEDED') return order;

      if (payment.amount !== toKobo(order.amount) || payment.currency !== 'NGN') {
        await manager.save(OrderEvent, manager.create(OrderEvent, {
          orderId: order.id, action: 'AMOUNT_MISMATCH',
          metaData: { expected: order.amount, paid: toNaira(payment.amount), currency: payment.currency },
        }));
        return order;
      }

      order.status = OrderStatus.PAID;
      order.paidAt = payment.paidAt ?? new Date();
      await manager.save(Order, order);
      await manager.save(OrderEvent, manager.create(OrderEvent, {
        orderId: order.id, action: 'PAID',
        metaData: { provider: payment.provider, providerReference: payment.providerReference },
      }));
      return order;
    });
  }
}
