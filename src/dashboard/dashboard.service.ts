import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from 'src/prisma/prisma.service';
import { ReportQueryDto } from './dto/report-query.dto';

@Injectable()
export class DashboardService {
  constructor(private readonly prisma: PrismaService) {}

  // ==================== SUMMARY ====================
  async getSummary(storeId: string) {
    // 1. Count products + aggregate stock value
    const products = await this.prisma.product.findMany({
      where: { storeId },
      select: { salePrice: true, stockQuantity: true },
    });

    const totalProducts = products.length;
    const totalStockValue = products.reduce(
      (sum, p) => sum + Number(p.salePrice) * p.stockQuantity,
      0,
    );

    // 2. Aggregate sales
    const salesAgg = await this.prisma.sale.aggregate({
      where: { storeId },
      _count: { id: true },
      _sum: { totalAmount: true, totalQuantity: true },
    });

    // 3. Count users
    const totalUsers = await this.prisma.user.count({
      where: { storeId },
    });

    return {
      totalProducts,
      totalStockValue: Number(totalStockValue.toFixed(2)),
      totalSales: salesAgg._count.id,
      totalRevenue: Number(salesAgg._sum.totalAmount ?? 0),
      totalItemsSold: salesAgg._sum.totalQuantity ?? 0,
      totalUsers,
    };
  }

  // ==================== SALES TODAY ====================
  async getSalesToday(store_id: string) {
    const startOfDay = new Date();
    startOfDay.setHours(0, 0, 0, 0);

    const endOfDay = new Date();
    endOfDay.setHours(23, 59, 59, 999);

    const agg = await this.prisma.sale.aggregate({
      where: {
        storeId: store_id,
        createdAt: { gte: startOfDay, lte: endOfDay },
      },
      _count: { id: true },
      _sum: { totalAmount: true, totalQuantity: true },
    });

    return {
      count: agg._count.id,
      revenue: Number(agg._sum.totalAmount ?? 0),
      itemsSold: agg._sum.totalQuantity ?? 0,
    };
  }

  // ==================== SALES REPORT (DAILY / MONTHLY) ====================
  async getReport(storeId: string, query: ReportQueryDto) {
    const granularity = query.granularity ?? 'day';
    const format = granularity === 'month' ? 'YYYY-MM' : 'YYYY-MM-DD';

    // Timezone comes from the store (set by the frontend when creating/updating the store)
    const store = await this.prisma.store.findUnique({
      where: { id: storeId },
      select: { timezone: true },
    });
    if (!store) {
      throw new NotFoundException('Store not found');
    }
    const timezone = store.timezone;

    // Default range: this month until today (day) or the last 12 months (month),
    // in the store's timezone
    const today = new Intl.DateTimeFormat('en-CA', {
      timeZone: timezone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(new Date());

    const from =
      query.from ??
      (granularity === 'month'
        ? this.firstDayMonthsAgo(today, 11)
        : `${today.slice(0, 7)}-01`);
    const to = query.to ?? today;

    const rows = await this.prisma.$queryRaw<
      {
        period: string;
        revenue: string;
        items_sold: number;
        profit: string;
        sales_count: number;
      }[]
    >`
      SELECT
        to_char(date_trunc(${granularity}, s."createdAt" AT TIME ZONE ${timezone}), ${format}::text) AS period,
        COALESCE(SUM(si."subtotal"), 0)::text AS revenue,
        COALESCE(SUM(si."quantity"), 0)::int AS items_sold,
        COALESCE(SUM(si."subtotal" - si."unitCost" * si."quantity"), 0)::text AS profit,
        COUNT(DISTINCT s.id)::int AS sales_count
      FROM sales s
      JOIN sale_items si ON si."saleId" = s.id
      WHERE s."storeId" = ${storeId}
        AND s."createdAt" >= (${from}::date::timestamp AT TIME ZONE ${timezone})
        AND s."createdAt" < ((${to}::date + 1)::timestamp AT TIME ZONE ${timezone})
      GROUP BY 1
      ORDER BY 1 DESC
    `;

    const result = rows.map((row) => ({
      period: row.period,
      revenue: Number(row.revenue),
      itemsSold: row.items_sold,
      profit: Number(row.profit),
      salesCount: row.sales_count,
    }));

    const byPeriod = new Map(result.map((row) => [row.period, row]));

    // Return every period in the range (day or month), zero-filled when no sales
    const periods: string[] = [];

    if (granularity === 'month') {
      const [fromYear, fromMonth] = from.slice(0, 7).split('-').map(Number);
      const [toYear, toMonth] = to.slice(0, 7).split('-').map(Number);

      let year = fromYear;
      let month = fromMonth;
      while (year < toYear || (year === toYear && month <= toMonth)) {
        periods.push(`${year}-${String(month).padStart(2, '0')}`);
        month += 1;
        if (month > 12) {
          month = 1;
          year += 1;
        }
      }
    } else {
      const start = new Date(`${from.slice(0, 10)}T00:00:00Z`);
      const end = new Date(`${to.slice(0, 10)}T00:00:00Z`);

      for (
        const day = new Date(start);
        day <= end;
        day.setUTCDate(day.getUTCDate() + 1)
      ) {
        periods.push(day.toISOString().slice(0, 10));
      }
    }
    // return zero if there is no data otherwise send data
    return periods.map(
      (period) =>
        byPeriod.get(period) ?? {
          period,
          revenue: 0,
          itemsSold: 0,
          profit: 0,
          salesCount: 0,
        },
    );
  }

  // ==================== MONTHLY TARGET (CURRENT MONTH) ====================
  async getTarget(storeId: string) {
    const store = await this.prisma.store.findUnique({
      where: { id: storeId },
      select: { timezone: true, monthlyTarget: true },
    });
    if (!store) {
      throw new NotFoundException('Store not found');
    }
    const timezone = store.timezone;

    const month = new Intl.DateTimeFormat('en-CA', {
      timeZone: timezone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    })
      .format(new Date())
      .slice(0, 7);

    const [row] = await this.prisma.$queryRaw<
      {
        month_revenue: string;
        today_revenue: string;
      }[]
    >`
      WITH b AS (
        SELECT date_trunc('month', now() AT TIME ZONE ${timezone}) AS month_start
      )
      SELECT
        COALESCE(SUM(CASE
          WHEN s."createdAt" >= (b.month_start AT TIME ZONE ${timezone})
           AND s."createdAt" < ((b.month_start + interval '1 month') AT TIME ZONE ${timezone})
          THEN s."totalAmount" END), 0)::text AS month_revenue,
        COALESCE(SUM(CASE
          WHEN s."createdAt" >= (date_trunc('day', now() AT TIME ZONE ${timezone}) AT TIME ZONE ${timezone})
           AND s."createdAt" < ((date_trunc('day', now() AT TIME ZONE ${timezone}) + interval '1 day') AT TIME ZONE ${timezone})
          THEN s."totalAmount" END), 0)::text AS today_revenue
      FROM sales s, b
      WHERE s."storeId" = ${storeId}
    `;

    const target = Number(store.monthlyTarget);
    const revenue = Number(row?.month_revenue ?? 0);

    return {
      month,
      target,
      revenue: this.round2(revenue),
      todayRevenue: this.round2(Number(row?.today_revenue ?? 0)),
      progress: target > 0 ? this.round2((revenue / target) * 100) : 0,
      remaining: this.round2(Math.max(target - revenue, 0)),
    };
  }

  async setTarget(storeId: string, target: number) {
    const store = await this.prisma.store.update({
      where: { id: storeId },
      data: { monthlyTarget: target },
      select: { monthlyTarget: true },
    });

    return { target: Number(store.monthlyTarget) };
  }

  private round2(value: number) {
    return Number(value.toFixed(2));
  }

  private firstDayMonthsAgo(today: string, months: number) {
    const [year, month] = today.slice(0, 7).split('-').map(Number);
    const date = new Date(Date.UTC(year, month - 1 - months, 1));
    return `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, '0')}-01`;
  }

  // ==================== LOW STOCK ====================
  async getLowStock(storeId: string, threshold: number) {
    return this.prisma.product.findMany({
      where: {
        storeId,
        stockQuantity: { lte: threshold },
      },
      select: {
        id: true,
        name: true,
        sku: true,
        stockQuantity: true,
        salePrice: true,
      },
      orderBy: { stockQuantity: 'asc' },
    });
  }

  // ==================== TOP PRODUCTS ====================
  async getTopProducts(store_id: string, limit: number) {
    // Group saleItem by product, sum quantity + subtotal, filter by store
    const grouped = await this.prisma.saleItem.groupBy({
      by: ['productId'],
      where: {
        // joins with "sales" table where ( sale.storeId = store_id )
        sale: { storeId: store_id },
      },
      _sum: { quantity: true, subtotal: true },
      orderBy: { _sum: { quantity: 'desc' } },
      take: limit,
    });

    if (grouped.length === 0) return [];

    // Fetch product details for the top products
    const productIds = grouped.map((g) => g.productId);
    const products = await this.prisma.product.findMany({
      where: { id: { in: productIds } },
      select: { id: true, name: true, sku: true },
    });

    const productMap = new Map(
      products.map((product) => [product.id, product]),
    );

    return grouped.map((g) => {
      const product = productMap.get(g.productId);
      return {
        productId: g.productId,
        name: product?.name ?? null,
        sku: product?.sku ?? null,
        quantitySold: g._sum.quantity ?? 0,
        revenue: Number(g._sum.subtotal ?? 0),
      };
    });
  }
}
