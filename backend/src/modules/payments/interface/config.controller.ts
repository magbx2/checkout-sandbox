import { Controller, Get } from '@nestjs/common';
import { ApiOkResponse, ApiTags } from '@nestjs/swagger';
import { unwrapOrThrow } from '../../../shared/interface/unwrap';
import { GetFeeConfigurationUseCase, type FeeConfigurationView } from '../application/get-fee-configuration.use-case';

@ApiTags('Config')
@Controller('config')
export class ConfigController {
  constructor(private readonly getFeeConfiguration: GetFeeConfigurationUseCase) {}

  @Get('fees')
  @ApiOkResponse({ description: 'Active fee configuration and acceptance terms' })
  async fees(): Promise<FeeConfigurationView> {
    return unwrapOrThrow(await this.getFeeConfiguration.execute());
  }
}
