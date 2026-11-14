import { BadRequestException, Controller, Get, Query } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { bankCodeFor, NIGERIAN_BANKS, PaymentsService, ProviderName } from '@kehindealade/nestjs-ng-payments';

@ApiTags('Banks')
@Controller('banks')
export class BanksController {
  constructor(private readonly payments: PaymentsService) {}

  @ApiOperation({ summary: '[PUBLIC] List banks', description: 'banks with the same id on every provider.' })
  @Get()
  findAll() {
    return NIGERIAN_BANKS.map((bank) => ({ id: bank.id, name: bank.name }));
  }

  @ApiOperation({ summary: '[PUBLIC] Look up an account name', description: 'name enquiry through the provider.' })
  @Get('resolve')
  resolve(
    @Query('accountNumber') accountNumber: string,
    @Query('bank') bank: string,
    @Query('provider') provider: ProviderName = 'FLUTTERWAVE',
  ) {
    if (!NIGERIAN_BANKS.some((item) => item.id === bank)) throw new BadRequestException(`Unknown bank ${bank}`);
    return this.payments.resolveAccount({ provider, accountNumber, bankCode: bankCodeFor(provider, bank) });
  }
}
