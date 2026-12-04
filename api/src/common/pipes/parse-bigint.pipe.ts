import { BadRequestException, Injectable, PipeTransform } from '@nestjs/common';

const POSTGRES_BIGINT_MAX = 9_223_372_036_854_775_807n;

@Injectable()
export class ParseBigIntPipe implements PipeTransform<string, string> {
  transform(value: string): string {
    if (!/^\d+$/.test(value)) {
      throw new BadRequestException('Validation failed (positive bigint string is expected)');
    }

    const parsed = BigInt(value);

    if (parsed <= 0n || parsed > POSTGRES_BIGINT_MAX) {
      throw new BadRequestException('Validation failed (positive bigint string is expected)');
    }

    return parsed.toString();
  }
}
