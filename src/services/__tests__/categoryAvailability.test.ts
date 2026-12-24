import { beforeEach, describe, expect, it, vi } from 'vitest';

const { patchMock } = vi.hoisted(() => ({ patchMock: vi.fn() }));

vi.mock('@/services/apiClient', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/services/apiClient')>()),
  apiClient: { patch: patchMock },
  withMock: (_mock: unknown, real: () => unknown) => real(),
  logAPI: vi.fn(),
}));

import { menuService } from '@/services/menuService';

describe('menuService.updateCategoryAvailability', () => {
  beforeEach(() => {
    patchMock.mockReset();
    patchMock.mockResolvedValue(undefined);
  });

  // La route est au pluriel et l'API attend une chaîne dans `status`.
  it.each([
    [true, 'true'],
    [false, 'false'],
  ])('envoie %s à la route des catégories', async (available, status) => {
    await menuService.updateCategoryAvailability('12', available);
    expect(patchMock).toHaveBeenCalledWith('/menu/products/categories/12/availability', { status });
  });
});
