import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { CreateProductsDto } from './dto/create-product.dto';
import { UpdateProductDto } from './dto/update-product.dto';
import { PrismaService } from 'src/prisma/prisma.service';

@Injectable()
export class ProductsService {
  constructor(private readonly prisma: PrismaService) {}

  async createProducts(dto: CreateProductsDto, storeId: string) {
    // 1. Check duplicate SKUs inside the request
    const seen = new Set<string>();
    for (const p of dto.products) {
      if (p.sku) {
        if (seen.has(p.sku)) {
          throw new ConflictException(`Duplicate SKU in request: ${p.sku}`);
        }
        seen.add(p.sku);
      }
    }

    // 2. Check SKUs against DB (sku is globally unique)
    const skus = dto.products.map((p) => p.sku).filter(Boolean) as string[];
    if (skus.length) {
      const existing = await this.prisma.product.findMany({
        where: { sku: { in: skus } },
        select: { sku: true },
      });
      if (existing.length) {
        throw new ConflictException(
          `SKU already exists: ${existing.map((e) => e.sku).join(', ')}`,
        );
      }
    }

    // 3. Create all in a transaction — all or nothing
    return this.prisma.$transaction(
      dto.products.map((p) =>
        this.prisma.product.create({
          // storeId comes from the caller (JWT), never from the body
          data: { ...p, storeId },
        }),
      ),
    );
  }

  async findAll(storeId: string) {
    return this.prisma.product.findMany({
      where: { storeId },
      orderBy: { createdAt: 'desc' }, // latest first
    });
  }

  async findOne(id: string, storeId: string) {
    return this.prisma.product.findUnique({
      where: { id, storeId },
    });
  }

  async update(
    id: string,
    updateProductDto: UpdateProductDto,
    storeId: string,
  ) {
    const product = await this.prisma.product.findUnique({
      where: { id, storeId },
    });

    if (!product) {
      throw new NotFoundException('Product not found');
    }

    return this.prisma.product.update({
      where: { id },
      data: {
        ...updateProductDto,
        storeId,
      },
      
    });
  }

  async remove(id: string, storeId: string) {
    // 1. Check if the product exists (and belongs to this store)
    const product = await this.prisma.product.findFirst({
      where: { id, storeId },
    });

    if (!product) {
      throw new NotFoundException(`Product with ID ${id} not found`);
    }

    // 2. Delete the product
    await this.prisma.product.delete({
      where: { id },
    });

    return { message: `Product ${id} deleted successfully` };
  }
}
