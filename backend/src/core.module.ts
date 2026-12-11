import { Global, Module } from '@nestjs/common';
import { loadConfig } from './config/env.config';
import { SystemClockAdapter } from './shared/infrastructure/system-clock.adapter';
import { UuidGeneratorAdapter } from './shared/infrastructure/uuid-generator.adapter';
import { APP_CONFIG, CLOCK, ID_GENERATOR } from './shared/tokens';

@Global()
@Module({
  providers: [
    { provide: APP_CONFIG, useFactory: loadConfig },
    { provide: CLOCK, useClass: SystemClockAdapter },
    { provide: ID_GENERATOR, useClass: UuidGeneratorAdapter },
  ],
  exports: [APP_CONFIG, CLOCK, ID_GENERATOR],
})
export class CoreModule {}
