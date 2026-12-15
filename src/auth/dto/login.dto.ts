import { IsEmail, IsIn, IsString, MinLength } from 'class-validator';

export class LoginDto {
  /**
   * User email address.
   * @example admin@store.com
   */
  @IsEmail({}, { message: 'Please provide a valid email' })
  email: string;

  /**
   * User password (minimum 6 characters).
   * @example password123
   */
  @IsString()
  @MinLength(6, { message: 'Password must be at least 6 characters' })
  password: string;

  /**
   * Which frontend app is logging in
   * example: pos
   */
  @IsIn(['dashboard', 'pos'], { message: 'client must be dashboard or pos' })
  client: 'dashboard' | 'pos';
}
