import { Controller, HttpCode, Post, RawBodyRequest, Req } from '@nestjs/common';
import { ApiExcludeController } from '@nestjs/swagger';
import { Request } from 'express';
import { PaymentWebhooksService } from '@kehindealade/nestjs-ng-payments';

@ApiExcludeController()
@Controller('webhooks')
export class WebhooksController {
  constructor(private readonly webhooks: PaymentWebhooksService) {}

  @Post('payments')
  @HttpCode(200)
  receive(@Req() req: RawBodyRequest<Request>) {
    return this.webhooks.handle(req.rawBody, req.headers, req.ip);
  }
}
