import { Controller, Get } from '@nestjs/common';
import { HealthService, type SystemStatusResponse } from '../health/health.service.js';

@Controller('api/v1')
export class StatusController {
  constructor(private readonly healthService: HealthService) {}

  @Get('status')
  getStatus(): SystemStatusResponse {
    return this.healthService.getSystemStatus();
  }
}
