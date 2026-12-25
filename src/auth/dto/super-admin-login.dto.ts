import { IsEmail, IsString, MinLength } from 'class-validator';

export class SuperAdminLoginDto {
  /**
   * Super Admin email
   * example: superadmin@system.com
   */
  @IsEmail({}, { message: 'Please provide a valid email' })
  email: string;

  /**
   * Super Admin password
   * example: admin123
   */
  @IsString()
  @MinLength(6)
  password: string;
}
