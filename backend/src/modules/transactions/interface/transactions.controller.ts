import {
  Body,
  Controller,
  Get,
  Headers,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Post,
  Res,
} from '@nestjs/common';
import { ApiCreatedResponse, ApiOkResponse, ApiTags } from '@nestjs/swagger';
import type { Response } from 'express';
import { unwrapOrThrow } from '../../../shared/interface/unwrap';
import { CreateTransactionUseCase } from '../application/create-transaction.use-case';
import { GetTransactionByIdUseCase, type TransactionDetailView } from '../application/get-transaction-by-id.use-case';
import { ProcessPaymentUseCase } from '../application/process-payment.use-case';
import { CreateTransactionDto } from './dto/create-transaction.dto';
import { PayTransactionDto } from './dto/pay-transaction.dto';

@ApiTags('Transactions')
@Controller('transactions')
export class TransactionsController {
  constructor(
    private readonly createTransaction: CreateTransactionUseCase,
    private readonly processPayment: ProcessPaymentUseCase,
    private readonly getTransactionById: GetTransactionByIdUseCase,
  ) {}

  @Post()
  @ApiCreatedResponse({ description: 'Transaction created or existing transaction returned' })
  async create(
    @Body() dto: CreateTransactionDto,
    @Headers('idempotency-key') idempotencyKey: string | undefined,
    @Res({ passthrough: true }) response: Response,
  ): Promise<TransactionDetailView> {
    const transaction = unwrapOrThrow(
      await this.createTransaction.execute({ ...dto, idempotencyKey: idempotencyKey ?? '' }),
    );
    response.header('Location', `/api/v1/transactions/${transaction.id}`);
    return unwrapOrThrow(await this.getTransactionById.execute(transaction.id));
  }

  @Post(':id/payments')
  @HttpCode(200)
  @ApiOkResponse({ description: 'Payment processed or reconciled' })
  async pay(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: PayTransactionDto,
  ): Promise<TransactionDetailView> {
    const transaction = unwrapOrThrow(
      await this.processPayment.execute({
        transactionId: id,
        cardToken: dto.cardToken,
        acceptanceToken: dto.acceptanceToken,
        installments: dto.installments,
      }),
    );
    return unwrapOrThrow(await this.getTransactionById.execute(transaction.id));
  }

  @Get(':id')
  @ApiOkResponse({ description: 'Transaction detail' })
  async detail(@Param('id', ParseUUIDPipe) id: string): Promise<TransactionDetailView> {
    return unwrapOrThrow(await this.getTransactionById.execute(id));
  }
}
