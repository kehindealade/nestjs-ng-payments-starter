import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsIn, IsNumber, IsOptional, IsString, Matches, Max, Min } from 'class-validator';
import { ProviderName } from '@kehindealade/nestjs-ng-payments';

export class CreatePayoutDto {
  @ApiProperty({ example: 1500, description: 'naira, up to 2 decimal places' })
  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(100)
  @Max(5000000)
  amount!: number;

  @ApiProperty({ example: '0690000032' })
  @Matches(/^\d{10}$/, { message: 'accountNumber must be 10 digits' })
  accountNumber!: string;

  @ApiProperty({ example: 'access', description: 'bank id from GET /banks' })
  @IsString()
  bank!: string;

  @ApiPropertyOptional({ enum: ['PAYSTACK', 'FLUTTERWAVE'], default: 'FLUTTERWAVE' })
  @IsOptional()
  @IsIn(['PAYSTACK', 'FLUTTERWAVE'])
  provider?: ProviderName;
}
