import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, Repository } from 'typeorm';
import { randomUUID } from 'crypto';
import {
  bankCodeFor, OnPaymentEvent, PaymentEvent, PaymentsError, PaymentsService, toKobo, Transfer,
} from '@kehindealade/nestjs-ng-payments';
import { Payout, PayoutStatus } from './payout.entity';
import { CreatePayoutDto } from './dto/create-payout.dto';

@Injectable()
export class PayoutsService {
  constructor(
    @InjectRepository(Payout) private readonly payouts: Repository<Payout>,
    private readonly dataSource: DataSource,
    private readonly payments: PaymentsService,
  ) {}

  async create(dto: CreatePayoutDto) {
    const provider = dto.provider ?? 'FLUTTERWAVE';
    let bankCode: string;
    try {
      bankCode = bankCodeFor(provider, dto.bank);
    } catch {
      throw new BadRequestException(`Unknown bank ${dto.bank}`);
    }

    const account = await this.payments.resolveAccount({ provider, accountNumber: dto.accountNumber, bankCode })
      .catch((error) => {
        if (error instanceof PaymentsError && error.code === 'REQUEST_REJECTED') {
          throw new BadRequestException('Account could not be verified');
        }
        throw error;
      });

    const payout = await this.payouts.save(this.payouts.create({
      reference: `pyt_${randomUUID().replace(/-/g, '')}`,
      amount: dto.amount.toFixed(2),
      provider, bank: dto.bank, accountNumber: dto.accountNumber, accountName: account.accountName,
      status: PayoutStatus.PENDING, providerReference: null, note: null,
    }));

    try {
      const transfer = await this.payments.transfer({
        provider, reference: payout.reference, amount: toKobo(payout.amount),
        accountNumber: payout.accountNumber, bankCode, accountName: payout.accountName, reason: 'Payout',
      });
      return this.apply(payout.reference, transfer);
    } catch (error) {
      if (!(error instanceof PaymentsError)) throw error;
      const unknown = ['TIMEOUT', 'PROVIDER_UNAVAILABLE'].includes(error.code);
      payout.note = unknown ? 'Outcome unknown, refresh this payout later' : error.message;
      if (!unknown) payout.status = PayoutStatus.FAILED;
      return this.payouts.save(payout);
    }
  }

  async findOne(id: string) {
    const payout = await this.payouts.findOneBy({ id });
    if (!payout) throw new NotFoundException('Payout not found');
    return payout;
  }

  async refresh(id: string) {
    const payout = await this.findOne(id);
    const transfer = await this.payments.getTransfer(payout.reference, payout.provider);
    return transfer ? this.apply(payout.reference, transfer) : payout;
  }

  @OnPaymentEvent('transfer.succeeded', 'transfer.failed', 'transfer.reversed')
  async transferUpdated(event: PaymentEvent) {
    if (event.reference && event.transfer) await this.apply(event.reference, event.transfer);
  }

  private async apply(reference: string, transfer: Transfer) {
    return this.dataSource.transaction(async (manager) => {
      const payout = await manager.findOne(Payout, { where: { reference }, lock: { mode: 'pessimistic_write' } });
      if (!payout) throw new NotFoundException('Payout not found');
      if (payout.status === PayoutStatus.REVERSED) return payout;
      if (transfer.status === 'PENDING' && payout.status !== PayoutStatus.PENDING) return payout;
      payout.status = PayoutStatus[transfer.status];
      payout.providerReference = transfer.providerReference;
      payout.note = null;
      return manager.save(Payout, payout);
    });
  }
}
