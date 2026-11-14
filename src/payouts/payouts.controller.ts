import { Body, Controller, Get, Param, ParseUUIDPipe, Post } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { PayoutsService } from './payouts.service';
import { CreatePayoutDto } from './dto/create-payout.dto';

@ApiTags('Payouts')
@Controller('payouts')
export class PayoutsController {
  constructor(private readonly payouts: PayoutsService) {}

  @ApiOperation({
    summary: '[PUBLIC] Send a payout',
    description: 'verifies the account name, saves the payout, then sends it. never pays twice for one payout.',
  })
  @Post()
  create(@Body() dto: CreatePayoutDto) {
    return this.payouts.create(dto);
  }

  @ApiOperation({ summary: '[PUBLIC] Get a payout', description: 'payout status as last known.' })
  @Get(':id')
  findOne(@Param('id', ParseUUIDPipe) id: string) {
    return this.payouts.findOne(id);
  }

  @ApiOperation({
    summary: '[PUBLIC] Refresh a payout',
    description: 'asks the provider for the latest status, e.g. after a timeout.',
  })
  @Post(':id/refresh')
  refresh(@Param('id', ParseUUIDPipe) id: string) {
    return this.payouts.refresh(id);
  }
}
