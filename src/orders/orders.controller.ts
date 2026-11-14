import { Body, Controller, Get, Param, ParseUUIDPipe, Post, Query } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { OrdersService } from './orders.service';
import { CreateOrderDto } from './dto/create-order.dto';

@ApiTags('Orders')
@Controller('orders')
export class OrdersController {
  constructor(private readonly orders: OrdersService) {}

  @ApiOperation({
    summary: '[PUBLIC] Create an order',
    description: 'saves the order and returns a checkout link from the chosen provider.',
  })
  @Post()
  create(@Body() dto: CreateOrderDto) {
    return this.orders.create(dto);
  }

  @ApiOperation({
    summary: '[PUBLIC] Payment callback',
    description: 'where the provider sends the customer back. re-verifies the payment, never trusts the redirect.',
  })
  @Get('callback')
  callback(@Query('reference') reference?: string, @Query('tx_ref') txRef?: string) {
    return this.orders.confirm(reference ?? txRef ?? '');
  }

  @ApiOperation({ summary: '[PUBLIC] Get an order', description: 'order status and amount.' })
  @Get(':id')
  findOne(@Param('id', ParseUUIDPipe) id: string) {
    return this.orders.findOne(id);
  }

  @ApiOperation({
    summary: '[PUBLIC] Refund an order',
    description: 'refunds a paid order in full. locked, so two clicks cannot refund twice.',
  })
  @Post(':id/refund')
  refund(@Param('id', ParseUUIDPipe) id: string) {
    return this.orders.refund(id);
  }
}
