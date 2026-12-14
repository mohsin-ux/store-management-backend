import {
  Body,
  Controller,
  Get,
  Put,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiOperation,
  ApiQuery,
  ApiResponse,
  ApiTags,
} from '@nestjs/swagger';
import type { Request } from 'express';
import { DashboardService } from './dashboard.service';
import { ReportQueryDto } from './dto/report-query.dto';
import { SetTargetDto } from './dto/set-target.dto';
import { AuthGuard } from 'src/common/guards/auth.guard';
import { RolesGuard } from 'src/common/guards/roles.guard';
import { Roles } from 'src/common/decorators/roles.decorator';
import { RoleName } from 'generated/prisma/enums';

@ApiTags('Dashboard')
@ApiBearerAuth()
@Controller('dashboard')
@UseGuards(AuthGuard, RolesGuard)
export class DashboardController {
  constructor(private readonly dashboardService: DashboardService) {}

  // ==================== SUMMARY ====================
  @Get('summary')
  @Roles(RoleName.ADMIN, RoleName.INVENTORY_MANAGER)
  @ApiOperation({ summary: 'Store KPI summary' })
  @ApiResponse({ status: 200, description: 'Summary metrics' })
  getSummary(@Req() req: Request) {
    const user = req.user as any;
    return this.dashboardService.getSummary(user.storeId);
  }

  // ==================== SALES TODAY ====================
  @Get('sales-today')
  @Roles(RoleName.ADMIN, RoleName.SALESMAN)
  @ApiOperation({ summary: "Today's sales metrics" })
  @ApiResponse({ status: 200, description: 'Sales today metrics' })
  getSalesToday(@Req() req: Request) {
    const user = req.user as any;
    return this.dashboardService.getSalesToday(user.storeId);
  }

  // ==================== SALES REPORT (DAILY / MONTHLY) ====================
  @Get('report')
  @Roles(RoleName.ADMIN)
  @ApiOperation({
    summary: 'Revenue, items sold and profit grouped by day or month',
  })
  @ApiQuery({ name: 'granularity', required: false, enum: ['day', 'month'] })
  @ApiQuery({ name: 'from', required: false, example: '2026-11-01' })
  @ApiQuery({ name: 'to', required: false, example: '2026-12-10' })
  @ApiResponse({ status: 200, description: 'Sales report' })
  getReport(@Req() req: Request, @Query() query: ReportQueryDto) {
    const user = req.user as any;
    return this.dashboardService.getReport(user.storeId, query);
  }

  // ==================== MONTHLY TARGET ====================
  @Get('target')
  @Roles(RoleName.ADMIN)
  @ApiOperation({ summary: 'Current month target with progress' })
  @ApiResponse({ status: 200, description: 'Monthly target progress' })
  getTarget(@Req() req: Request) {
    const user = req.user as any;
    return this.dashboardService.getTarget(user.storeId);
  }

  @Put('target')
  @Roles(RoleName.ADMIN)
  @ApiOperation({ summary: 'Set the current month target' })
  @ApiResponse({ status: 200, description: 'Target updated' })
  setTarget(@Req() req: Request, @Body() dto: SetTargetDto) {
    const user = req.user as any;
    return this.dashboardService.setTarget(user.storeId, dto.target);
  }

  // ==================== LOW STOCK ====================
  @Get('low-stock')
  @Roles(RoleName.ADMIN, RoleName.INVENTORY_MANAGER)
  @ApiOperation({ summary: 'Products with low stock' })
  @ApiQuery({ name: 'threshold', required: false, example: 5 })
  @ApiResponse({ status: 200, description: 'Low stock products' })
  getLowStock(@Req() req: Request, @Query('threshold') threshold?: string) {
    const user = req.user as any;
    const thresholdNum = threshold ? parseInt(threshold, 10) : 5;
    return this.dashboardService.getLowStock(user.storeId, thresholdNum);
  }

  // ==================== TOP PRODUCTS ====================
  @Get('top-products')
  @Roles(RoleName.ADMIN)
  @ApiOperation({ summary: 'Top-selling products' })
  @ApiQuery({ name: 'limit', required: false, example: 5 })
  @ApiResponse({ status: 200, description: 'Top products' })
  getTopProducts(@Req() req: Request, @Query('limit') limit?: string) {
    const user = req.user as any;
    const limitNum = limit ? parseInt(limit, 10) : 5;
    return this.dashboardService.getTopProducts(user.storeId, limitNum);
  }
}
