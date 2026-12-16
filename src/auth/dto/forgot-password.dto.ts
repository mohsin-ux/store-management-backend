import { IsEmail } from 'class-validator';

export class ForgotPasswordDto {
  /**
   * Account email
   * example: owner@store.com
   */
  @IsEmail({}, { message: 'Please provide a valid email' })
  email: string;
}
