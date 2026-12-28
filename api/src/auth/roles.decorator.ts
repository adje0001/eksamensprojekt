import { SetMetadata } from '@nestjs/common';

export const ROLES_KEY = 'roles';

// @Roles('admin') on a controller or route: only users with one of these roles get through.
// Read by RolesGuard, which must run after JwtAuthGuard: @UseGuards(JwtAuthGuard, RolesGuard).
export const Roles = (...roles: string[]) => SetMetadata(ROLES_KEY, roles);
