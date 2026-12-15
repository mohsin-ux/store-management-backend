import { IsString, MaxLength, MinLength } from 'class-validator';

export class ResetPasswordDto {
  /**
   * New temporary password (minimum 8 characters)
   * example: tempPass123
   */
  @IsString()
  @MinLength(8, { message: 'Password must be at least 8 characters' })
  @MaxLength(32)
  newPassword: string;
}
