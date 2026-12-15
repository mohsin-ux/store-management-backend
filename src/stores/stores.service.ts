import {
  ConflictException,
  Injectable,
  InternalServerErrorException,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from 'src/prisma/prisma.service';
import { CreateStoreDto } from './dto/create-store.dto';
import { RoleName } from '../../generated/prisma/client';
import * as bcrypt from 'bcrypt';
import { UpdateStoreDto } from './dto/update-store.dto';

@Injectable()
export class StoresService {
  constructor(private readonly prisma: PrismaService) {}

  async createStore(dto: CreateStoreDto) {
    const { name, phone, address, timezone, ownerName, ownerEmail, ownerPassword } = dto;

    // 1. Check duplicate email
    const existingUser = await this.prisma.user.findUnique({
      where: { email: ownerEmail },
    });
    if (existingUser) {
      throw new ConflictException('Owner email already exists');
    }

    // 2. Get ADMIN role
    const adminRole = await this.prisma.role.findUnique({
      where: { name: RoleName.ADMIN },
    });
    if (!adminRole) {
      throw new InternalServerErrorException(
        'ADMIN role not seeded. Run seed script.',
      );
    }

    // 3. Create store + owner atomically
    return this.prisma.$transaction(async (tx) => {
      const store = await tx.store.create({
        data: { name, phone, address, timezone },
      });

      const hashedPassword = await bcrypt.hash(ownerPassword, 10);
      const owner = await tx.user.create({
        data: {
          name: ownerName,
          email: ownerEmail,
          password: hashedPassword,
          roleId: adminRole.id,
          storeId: store.id,
          isSuperAdmin: false,
        },
        select: {
          id: true,
          name: true,
          email: true,
          storeId: true,
          isSuperAdmin: true,
          role: { select: { name: true } },
          createdAt: true,
        },
      });

      return {
        store: {
          id: store.id,
          name: store.name,
          phone: store.phone,
          address: store.address,
          timezone: store.timezone,
        },
        owner,
      };
    });
  }

  // ==================== FIND ALL ====================
  async findAll() {
    return this.prisma.store.findMany({
      orderBy: { createdAt: 'desc' },
      include: {
        _count: {
          select: { users: true, products: true, sales: true },
        },
      },
    });
  }

  // ==================== FIND ONE ====================
  async findOne(id: string) {
    const store = await this.prisma.store.findUnique({
      where: { id },
      include: {
        users: {
          where: { role: { name: RoleName.ADMIN } },
          select: {
            id: true,
            name: true,
            email: true,
            createdAt: true,
          },
        },
        _count: {
          select: { users: true, products: true, sales: true },
        },
      },
    });

    if (!store) {
      throw new NotFoundException('Store not found');
    }

    return store;
  }

  // ==================== UPDATE ====================
  async update(id: string, dto: UpdateStoreDto) {
    const store = await this.prisma.store.findUnique({ where: { id } });
    if (!store) {
      throw new NotFoundException('Store not found');
    }

    return this.prisma.store.update({
      where: { id },
      data: dto,
    });
  }

  // ==================== RESET OWNER PASSWORD ====================
  async resetOwnerPassword(storeId: string, newPassword: string) {
    // 1. Store must exist
    const store = await this.prisma.store.findUnique({
      where: { id: storeId },
      select: { id: true },
    });
    if (!store) {
      throw new NotFoundException('Store not found');
    }

    // 2. Find the owner (the store's ADMIN)
    const owner = await this.prisma.user.findFirst({
      where: { storeId, role: { name: RoleName.ADMIN } },
      select: { id: true },
    });
    if (!owner) {
      throw new NotFoundException('Store owner not found');
    }

    // 3. Hash and save, forcing a password change on next login
    const hashedPassword = await bcrypt.hash(newPassword, 10);
    await this.prisma.user.update({
      where: { id: owner.id },
      data: { password: hashedPassword, mustChangePassword: true },
    });

    // 4. Force logout on every device
    await this.prisma.refresh_token.updateMany({
      where: { userId: owner.id, revokedAt: null },
      data: { revokedAt: new Date() },
    });

    return { message: 'Owner password reset successfully' };
  }

  // ==================== REMOVE ====================
  async remove(id: string) {
    const store = await this.prisma.store.findUnique({ where: { id } });
    if (!store) {
      throw new NotFoundException('Store not found');
    }

    await this.prisma.store.delete({ where: { id } });

    return { message: 'Store deleted successfully' };
  }
}
