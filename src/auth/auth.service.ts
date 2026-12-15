import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { PrismaService } from 'src/prisma/prisma.service';
import { LoginDto } from './dto/login.dto';
import { ChangePasswordDto } from './dto/change-password.dto';
import { RoleName } from 'generated/prisma/enums';
import * as bcrypt from 'bcrypt';
import { randomBytes } from 'crypto';

@Injectable()
export class AuthService {
  constructor(
    private readonly jwtService: JwtService,
    private readonly prisma: PrismaService,
  ) {}

  // ==================== LOGIN USER ====================
  async login(loginUserDto: LoginDto) {
    const { email, password, client } = loginUserDto;

    // 1. Check if user exists
    const user = await this.prisma.user.findUnique({
      where: { email },
      include: {
        role: true,
      },
    });
    if (!user) {
      throw new UnauthorizedException(
        'User not found because the user is not exists',
      );
    }

    // 2. Check if password is valid
    const isPasswordValid = await bcrypt.compare(password, user.password);
    if (!isPasswordValid) {
      throw new UnauthorizedException('Invalid password');
    }

    // 3. Access rules per client app
    // Super Admin cannot use either store app
    if (user.isSuperAdmin) {
      throw new ForbiddenException(
        'Super Admin must use the platform panel, not POS or Dashboard',
      );
    }

    // Dashboard is for the store owner (ADMIN) only
    if (client === 'dashboard' && user.role?.name !== RoleName.ADMIN) {
      throw new ForbiddenException(
        'Only the store owner can access the dashboard',
      );
    }

    // 4. Generate tokens
    const accessToken = await this.signAccessToken(user.id, user.email);
    const refreshToken = await this.signRefreshToken(user.id, user.email);
    // const  {password, ...responseUser}= user

    // 5. Never leak the password hash
    const { password: _password, ...safeUser } = user;

    return {
      access_token: accessToken,
      refresh_token: refreshToken,
      user: safeUser,
    };
  }

  // ==================== CHANGE OWN PASSWORD ====================
  async changePassword(userId: string, dto: ChangePasswordDto) {
    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!user) {
      throw new UnauthorizedException('User not found');
    }

    const isValid = await bcrypt.compare(dto.currentPassword, user.password);
    if (!isValid) {
      throw new UnauthorizedException('Current password is incorrect');
    }

    if (dto.currentPassword === dto.newPassword) {
      throw new BadRequestException(
        'New password must be different from the current password',
      );
    }

    const hashedPassword = await bcrypt.hash(dto.newPassword, 10);

    await this.prisma.user.update({
      where: { id: userId },
      data: { password: hashedPassword, mustChangePassword: false },
    });

    // Force logout on every device
    await this.prisma.refresh_token.updateMany({
      where: { userId, revokedAt: null },
      data: { revokedAt: new Date() },
    });

    return { message: 'Password changed. Please log in again.' };
  }

  // ==================== GET LOGGED IN USER INFO ====================
  async getUserInfo(userId: string) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      include: {
        role: true,
        store: true,
      },
    });

    if (!user) {
      throw new UnauthorizedException('User not found');
    }

    const { password, ...userInfo } = user;
    return userInfo;
  }

  // ==================== LOGOUT USER ====================
  async logout(refreshToken: string) {
    if (refreshToken) {
      await this.prisma.refresh_token.updateMany({
        where: { token: refreshToken, revokedAt: null },
        data: { revokedAt: new Date() },
      });
    }
    return { message: 'Logout successful' };
  }

  // ==================== REFRESH TOKEN ====================
  async refreshToken(refreshToken: string) {
    const storedToken = await this.verifyRefreshToken(refreshToken);
    const accessToken = await this.signAccessToken(
      storedToken.user.id,
      storedToken.user.email,
    );
    const newRefreshToken = await this.signRefreshToken(
      storedToken.user.id,
      storedToken.user.email,
    );

    // Revoke old token
    await this.prisma.refresh_token.update({
      where: { id: storedToken.id },
      data: { revokedAt: new Date() },
    });
    return {
      access_token: accessToken,
      refresh_token: newRefreshToken,
    };
  }

  // ==================== DELETE THE USER BY USER ID ====================
  async deleteUser(userId: string) {
    const user = await this.prisma.user.findUnique({
      where: {
        id: userId,
      },
    });
    if (!user) {
      throw new UnauthorizedException('user not found');
    }

    await this.prisma.user.delete({
      where: {
        id: userId,
      },
    });
    return 'User is deleted now successfully';
  }

  // ==================== VALIDATE USER FOR JWT (FOR AUTH GUARD) ====================
  async validateUser(userId: string) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      include: {
        role: true,
      },
    });

    if (!user) {
      throw new UnauthorizedException('User not found');
    }

    return {
      id: user.id,
      email: user.email,
      name: user.name,
      role: user.role?.name,
      storeId: user.storeId,
      isSuperAdmin: user.isSuperAdmin,
      mustChangePassword: user.mustChangePassword,
    };
  }

  // ==================== GENERATE ACCESS TOKEN ====================
  private async signAccessToken(userId: string, email: string) {
    const payload = { sub: userId, email };
    return this.jwtService.signAsync(payload);
  }

  // ==================== GENERATE REFRESH TOKEN IN DATABASE ====================
  private async signRefreshToken(userId: string, email: string) {
    const expiresAt = new Date();
    expiresAt.setDate(expiresAt.getDate() + 7);
    const refreshToken = await this.prisma.refresh_token.create({
      data: {
        userId: userId,
        token: randomBytes(32).toString('hex'),
        expiresAt: expiresAt,
      },
    });
    if (!refreshToken) {
      throw new UnauthorizedException('Failed to generate refresh token');
    }

    return refreshToken.token;
  }

  // ==================== VERIFY REFRESH TOKEN ====================
  private async verifyRefreshToken(refreshToken: string) {
    const isTokenExist = await this.prisma.refresh_token.findFirst({
      where: {
        token: refreshToken,
        revokedAt: null,
        expiresAt: {
          gt: new Date(),
        },
      },
      include: {
        user: {
          include: {
            role: true,
          },
        },
      },
    });
    if (!isTokenExist) {
      throw new UnauthorizedException('Invalid refresh token');
    }
    return isTokenExist;
  }
}
