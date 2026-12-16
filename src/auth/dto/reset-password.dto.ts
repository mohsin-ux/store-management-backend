import { IsString, MaxLength, MinLength } from 'class-validator';

export class ResetPasswordDto {
  /**
   * Reset token from the email link
   * example: 9f8a7b6c5d4e...
   */
  @IsString()
  token: string;

  /**
   * New password (minimum 8 characters)
   * example: newPassword456
   */
  @IsString()
  @MinLength(8, { message: 'Password must be at least 8 characters' })
  @MaxLength(32)
  newPassword: string;
}
