import 'reflect-metadata';
import { ValidationPipe } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import helmet from 'helmet';
import { AppModule } from './app.module';
import { loadConfig } from './config/env.config';
import { PiiMaskingLogger } from './shared/infrastructure/logger/pii-masking.logger';
import { ProblemDetailsFilter } from './shared/interface/problem-details.filter';

async function bootstrap(): Promise<void> {
  const config = loadConfig();
  const app = await NestFactory.create(AppModule, {
    bufferLogs: true,
    logger: new PiiMaskingLogger(),
  });
  app.setGlobalPrefix('api/v1');
  app.use(
    helmet({
      contentSecurityPolicy: { directives: { defaultSrc: ["'self'"], frameAncestors: ["'none'"] } },
      hsts: { maxAge: 31536000, includeSubDomains: true },
      referrerPolicy: { policy: 'no-referrer' },
    }),
  );
  app.enableCors({ origin: config.frontendOrigin, credentials: false });
  app.useGlobalPipes(
    new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true }),
  );
  app.useGlobalFilters(new ProblemDetailsFilter());
  app.enableShutdownHooks();

  const swagger = new DocumentBuilder()
    .setTitle('Single-Product Checkout & Payment Orchestration API')
    .setVersion('1.0.0')
    .build();
  SwaggerModule.setup('/docs', app, SwaggerModule.createDocument(app, swagger));

  await app.listen(config.port);
}

void bootstrap();
