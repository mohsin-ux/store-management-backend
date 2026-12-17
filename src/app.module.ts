import { Module } from '@nestjs/common';
import { AppController } from './app.controller';
import { AppService } from './app.service';
import { PrismaModule } from './prisma/prisma.module';
import { AuthModule } from './auth/auth.module';
import { StoresModule } from './stores/stores.module';
import { UsersModule } from './users/users.module';
import { ProductsModule } from './products/products.module';
import { APP_INTERCEPTOR } from '@nestjs/core';
import { ScheduleModule } from '@nestjs/schedule';
import { ResponseInterceptor } from './common/interceptors/response.interceptor';
import { RefreshTokenCleanupService } from './common/cron/refresh-token-cleanup.service';
import { SalesModule } from './sales/sales.module';
import { DashboardModule } from './dashboard/dashboard.module';

@Module({
  imports: [
    ScheduleModule.forRoot(),
    PrismaModule,
    AuthModule,
    StoresModule,
    UsersModule,
    ProductsModule,
    SalesModule,
    DashboardModule,
  ],
  controllers: [AppController],
  providers: [
    AppService,
    RefreshTokenCleanupService,
    {
      provide: APP_INTERCEPTOR, // ← special token: "run this on every request"
      useClass: ResponseInterceptor, // ← NestJS creates the instance AND injects Reflector automatically
    },
  ],
})
export class AppModule {}