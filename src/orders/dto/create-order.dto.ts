import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import { IsEmail, IsIn, IsNumber, IsOptional, Max, Min } from 'class-validator';
import { ProviderName } from '@kehindealade/nestjs-ng-payments';

export class CreateOrderDto {
  @ApiProperty({ example: 'buyer@example.com' })
  @Transform(({ value }) => typeof value === 'string' ? value.trim().toLowerCase() : value)
  @IsEmail()
  email!: string;

  @ApiProperty({ example: 5600.5, description: 'naira, up to 2 decimal places' })
  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(1)
  @Max(10000000)
  amount!: number;

  @ApiPropertyOptional({ enum: ['PAYSTACK', 'FLUTTERWAVE'], default: 'PAYSTACK' })
  @IsOptional()
  @IsIn(['PAYSTACK', 'FLUTTERWAVE'])
  provider?: ProviderName;
}
