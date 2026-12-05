import { Module } from '@nestjs/common';
import { StatusController } from '../status/status.controller.js';
import { HealthController } from './health.controller.js';
import { HealthService } from './health.service.js';

@Module({
  controllers: [HealthController, StatusController],
  providers: [HealthService],
})
export class HealthModule {}
