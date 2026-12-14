import { IsNumber, Min } from 'class-validator';

export class SetTargetDto {
  @IsNumber()
  @Min(0)
  target: number;
}
