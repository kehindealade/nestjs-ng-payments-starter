import { INestApplication, ValidationPipe } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { Test } from '@nestjs/testing';
import { TypeOrmModule } from '@nestjs/typeorm';
import request from 'supertest';
import { DataSource } from 'typeorm';
import { FakePayments, PaymentsTestingModule, signWebhook } from '@kehindealade/nestjs-ng-payments/testing';
import { database } from '../src/app.module';
import { OrdersModule } from '../src/orders/orders.module';
import { PayoutsModule } from '../src/payouts/payouts.module';
import { BanksController } from '../src/banks/banks.controller';
import { WebhooksController } from '../src/payments/webhooks.controller';
import { OrderEvent } from '../src/orders/order-event.entity';

describe('Payments Starter (e2e)', () => {
  let app: INestApplication;
  let fakes: FakePayments;
  let dataSource: DataSource;

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [
        ConfigModule.forRoot({ isGlobal: true }),
        TypeOrmModule.forRootAsync({
          inject: [ConfigService],
          useFactory: (config: ConfigService) => ({ ...database(config), synchronize: true }),
        }),
        PaymentsTestingModule.forRoot(),
        OrdersModule,
        PayoutsModule,
      ],
      controllers: [BanksController, WebhooksController],
    }).compile();

    app = moduleRef.createNestApplication({ rawBody: true });
    app.useGlobalPipes(new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
    }));
    await app.init();
    fakes = moduleRef.get(FakePayments);
    dataSource = moduleRef.get(DataSource);
  });

  afterAll(async () => {
    await app.close();
  });

  const webhook = (body: unknown) => {
    const { rawBody, headers } = signWebhook('PAYSTACK', body);
    return request(app.getHttpServer())
      .post('/webhooks/payments')
      .set('Content-Type', 'application/json')
      .set(headers)
      .send(rawBody.toString());
  };

  it('takes an order from checkout to paid to refunded', async () => {
    const created = await request(app.getHttpServer())
      .post('/orders')
      .send({ email: 'Buyer@Example.com', amount: 5600.5 })
      .expect(201);
    expect(created.body).toMatchObject({ email: 'buyer@example.com', amount: '5600.50', status: 'PENDING_PAYMENT' });
    const { id, reference } = created.body;

    await webhook({ event: 'charge.success', data: { id: 2, reference } }).expect(503);
    expect((await request(app.getHttpServer()).get(`/orders/${id}`)).body.status).toBe('PENDING_PAYMENT');

    fakes.paystack.completePayment(reference);
    await webhook({ event: 'charge.success', data: { id: 2, reference } }).expect(200);
    const duplicate = await webhook({ event: 'charge.success', data: { id: 2, reference } }).expect(200);
    expect(duplicate.body.duplicate).toBe(true);

    const paid = await request(app.getHttpServer()).get(`/orders/${id}`).expect(200);
    expect(paid.body.status).toBe('PAID');

    const refunds = await Promise.all([
      request(app.getHttpServer()).post(`/orders/${id}/refund`),
      request(app.getHttpServer()).post(`/orders/${id}/refund`),
    ]);
    expect(refunds.map((response) => response.status).sort()).toEqual([201, 400]);
    expect(fakes.paystack.refunds.filter((refund) => refund.transactionReference === reference)).toHaveLength(1);

    const events = await dataSource.getRepository(OrderEvent).findBy({ orderId: id });
    expect(events.map((event) => event.action).sort()).toEqual(['PAID', 'REFUNDED']);
  });

  it('keeps an order unpaid when the amount paid is wrong', async () => {
    const created = await request(app.getHttpServer()).post('/orders').send({ email: 'b@example.com', amount: 9000 }).expect(201);
    fakes.paystack.completePayment(created.body.reference).amount = 100;

    const confirmed = await request(app.getHttpServer())
      .get('/orders/callback')
      .query({ reference: created.body.reference })
      .expect(200);
    expect(confirmed.body.status).toBe('PENDING_PAYMENT');

    const events = await dataSource.getRepository(OrderEvent).findBy({ orderId: created.body.id });
    expect(events).toMatchObject([{ action: 'AMOUNT_MISMATCH', metaData: { expected: '9000.00', paid: '1.00' } }]);
  });

  it('sends a payout once, even when the response is lost', async () => {
    const payout = { amount: 1500, accountNumber: '0690000032', bank: 'access' };

    const sent = await request(app.getHttpServer()).post('/payouts').send(payout).expect(201);
    expect(sent.body).toMatchObject({ status: 'SUCCEEDED', amount: '1500.00', accountName: 'Test Account' });

    const before = fakes.flutterwave.transferCalls;
    fakes.flutterwave.failNext('transfer', 'TIMEOUT', { applied: true });
    const recovered = await request(app.getHttpServer()).post('/payouts').send(payout).expect(201);
    expect(recovered.body.status).toBe('SUCCEEDED');
    expect(fakes.flutterwave.transferCalls - before).toBe(1);

    fakes.flutterwave.failNext('transfer', 'TIMEOUT');
    const unknown = await request(app.getHttpServer()).post('/payouts').send(payout).expect(201);
    expect(unknown.body).toMatchObject({ status: 'PENDING', note: expect.stringContaining('refresh') });
    fakes.flutterwave.failNext('transfer', 'PROVIDER_UNAVAILABLE');
    const outage = await request(app.getHttpServer()).post('/payouts').send(payout).expect(201);
    expect(outage.body).toMatchObject({ status: 'PENDING', note: expect.stringContaining('refresh') });

    fakes.flutterwave.failNext('transfer', 'REQUEST_REJECTED');
    const rejected = await request(app.getHttpServer()).post('/payouts').send(payout).expect(201);
    expect(rejected.body.status).toBe('FAILED');

    const refreshed = await request(app.getHttpServer()).post(`/payouts/${unknown.body.id}/refresh`).expect(201);
    expect(refreshed.body.status).toBe('PENDING');
  });

  it('rejects payouts to unknown banks or bad account numbers', async () => {
    await request(app.getHttpServer()).post('/payouts').send({ amount: 1500, accountNumber: '0690000032', bank: 'nope' }).expect(400);
    await request(app.getHttpServer()).post('/payouts').send({ amount: 1500, accountNumber: '123', bank: 'access' }).expect(400);
    await request(app.getHttpServer()).post('/payouts').send({ amount: 1500, accountNumber: '0000000000', bank: 'access' }).expect(400);
  });

  it('lists banks and looks up account names', async () => {
    const banks = await request(app.getHttpServer()).get('/banks').expect(200);
    expect(banks.body).toEqual(expect.arrayContaining([{ id: 'kuda', name: 'Kuda Bank' }]));

    const account = await request(app.getHttpServer())
      .get('/banks/resolve')
      .query({ accountNumber: '0690000032', bank: 'access' })
      .expect(200);
    expect(account.body.accountName).toBe('Test Account');
  });
});
