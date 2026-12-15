import { IsNotEmpty, IsString, MaxLength, MinLength } from 'class-validator';

export class ChangePasswordDto {
  /**
   * Current password
   * example: password123
   */
  @IsString()
  @IsNotEmpty()
  currentPassword: string;

  /**
   * New password (minimum 8 characters)
   * example: newPassword456
   */
  @IsString()
  @MinLength(8, { message: 'Password must be at least 8 characters' })
  @MaxLength(32)
  newPassword: string;
}
