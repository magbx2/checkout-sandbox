import { IsIn, IsInt, IsOptional, IsString, Length, Matches, Max, Min } from 'class-validator';

export class PayTransactionDto {
  @IsString()
  @Length(4, 200)
  cardToken!: string;

  @IsString()
  @Length(4, 500)
  acceptanceToken!: string;

  @IsInt()
  @Min(1)
  @Max(36)
  installments!: number;

  @IsOptional()
  @IsIn(['VISA', 'MASTERCARD'])
  cardBrand?: 'VISA' | 'MASTERCARD';

  @IsOptional()
  @IsString()
  @Matches(/^\d{4}$/)
  cardLast4?: string;
}
