import 'reflect-metadata';
import { Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { NestFactory } from '@nestjs/core';
import helmet from 'helmet';
import { AppModule } from './app.module.js';
import { loggerLevelsFor, parseCorsOrigins, type AppEnvironment } from './config/env.js';

async function bootstrap(): Promise<void> {
  const app = await NestFactory.create(AppModule);
  const config = app.get(ConfigService);
  const nodeEnv = config.getOrThrow<AppEnvironment['NODE_ENV']>('NODE_ENV');
  const isProduction = nodeEnv === 'production';

  app.useLogger(loggerLevelsFor(config.getOrThrow<AppEnvironment['LOG_LEVEL']>('LOG_LEVEL')));
  app.use(
    helmet({
      hsts: isProduction,
      contentSecurityPolicy: isProduction ? undefined : false,
    }),
  );
  app.enableCors({
    origin: parseCorsOrigins(config.getOrThrow<string>('CORS_ORIGINS'), nodeEnv),
    credentials: true,
  });
  app.enableShutdownHooks();

  const port = config.getOrThrow<number>('API_PORT');
  await app.listen(port, '0.0.0.0');
  Logger.log(`School Management API listening on port ${port}`, 'Bootstrap');
}

bootstrap().catch((error: unknown) => {
  const name = error instanceof Error ? error.name : 'UnknownError';
  Logger.error(
    `API failed to start (${name}). Check configuration and database availability.`,
    undefined,
    'Bootstrap',
  );
  process.exit(1);
});
