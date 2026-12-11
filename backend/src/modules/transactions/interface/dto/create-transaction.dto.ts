import { Type } from 'class-transformer';
import {
  IsEmail,
  IsInt,
  IsString,
  IsUUID,
  Length,
  Matches,
  MaxLength,
  ValidateNested,
} from 'class-validator';

const COLOMBIAN_PHONE = /^(\+?57)?3\d{9}$/;

export class CustomerDto {
  @IsString()
  @Length(2, 150)
  fullName!: string;

  @IsEmail()
  @MaxLength(254)
  email!: string;

  @IsString()
  @Matches(COLOMBIAN_PHONE, { message: 'phone must be a plausible Colombian mobile number' })
  phone!: string;
}

export class DeliveryDto {
  @IsString()
  @Length(5, 200)
  addressLine!: string;

  @IsString()
  @Length(2, 100)
  city!: string;

  @IsString()
  @Length(2, 100)
  department!: string;

  @IsString()
  @Length(4, 20)
  postalCode!: string;

  @IsString()
  @Matches(COLOMBIAN_PHONE, { message: 'contactPhone must be a plausible Colombian mobile number' })
  contactPhone!: string;
}

export class CreateTransactionDto {
  @IsUUID()
  productId!: string;

  @IsInt()
  quantity!: number;

  @ValidateNested()
  @Type(() => CustomerDto)
  customer!: CustomerDto;

  @ValidateNested()
  @Type(() => DeliveryDto)
  delivery!: DeliveryDto;
}
