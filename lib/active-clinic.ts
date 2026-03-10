export const ACTIVE_CLINIC_COOKIE = "covet-active-clinic";
export const ACTIVE_CLINIC_COOKIE_MAX_AGE = 60 * 60 * 24 * 30;

export interface ActiveClinicOption {
  clinicId: string;
  clinicName: string;
  roleId: string;
  roleCode?: string;
  roleName: string;
  themeId: string;
  activatedAt: string | null;
}

export function resolveActiveClinic(
  memberships: ActiveClinicOption[],
  cookieClinicId?: string | null
) {
  if (memberships.length === 0) {
    return null;
  }

  if (cookieClinicId) {
    const match = memberships.find((membership) => membership.clinicId === cookieClinicId);
    if (match) {
      return match;
    }
  }

  return memberships[0];
}
