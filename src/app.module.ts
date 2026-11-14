import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { TypeOrmModule, TypeOrmModuleOptions } from '@nestjs/typeorm';
import { PaymentsModule } from '@kehindealade/nestjs-ng-payments';
import { OrdersModule } from './orders/orders.module';
import { PayoutsModule } from './payouts/payouts.module';
import { BanksController } from './banks/banks.controller';
import { WebhooksController } from './payments/webhooks.controller';
import { Order } from './orders/order.entity';
import { OrderEvent } from './orders/order-event.entity';
import { Payout } from './payouts/payout.entity';

export const database = (config: ConfigService): TypeOrmModuleOptions => ({
  type: 'postgres',
  host: config.get<string>('DB_HOST', 'localhost'),
  port: Number(config.get<string>('DB_PORT', '5432')),
  username: config.get<string>('DB_USERNAME', 'shop'),
  password: config.get<string>('DB_PASSWORD', 'shop'),
  database: config.get<string>('DB_DATABASE', 'shop'),
  entities: [Order, OrderEvent, Payout],
  synchronize: config.get<string>('NODE_ENV') !== 'production' && config.get<string>('DB_SYNC') === 'true',
});

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true }),
    TypeOrmModule.forRootAsync({ inject: [ConfigService], useFactory: database }),
    PaymentsModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService) => ({
        paystack: { secretKey: config.getOrThrow<string>('PAYSTACK_SECRET_KEY') },
        flutterwave: {
          secretKey: config.getOrThrow<string>('FLUTTERWAVE_SECRET_KEY'),
          secretHash: config.getOrThrow<string>('FLUTTERWAVE_SECRET_HASH'),
        },
      }),
    }),
    OrdersModule,
    PayoutsModule,
  ],
  controllers: [BanksController, WebhooksController],
})
export class AppModule {}
