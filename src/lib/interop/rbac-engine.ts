export type GovernmentRole = 'CITIZEN' | 'VILLAGE_OFFICER' | 'TEHSILDAR' | 'DISTRICT_COLLECTOR' | 'SYSTEM_ADMIN';

export interface RolePermissions {
  role: GovernmentRole;
  allowedActions: Array<'VIEW_OWN_CASES' | 'VIEW_ALL_CASES' | 'APPROVE_SCHEME' | 'READ_DIGILOCKER_DOCS' | 'CONFIGURE_WORKFLOW'>;
}

class RBACEngine {
  private roleMap: Map<GovernmentRole, RolePermissions> = new Map([
    [
      'CITIZEN',
      { role: 'CITIZEN', allowedActions: ['VIEW_OWN_CASES', 'READ_DIGILOCKER_DOCS'] }
    ],
    [
      'DISTRICT_COLLECTOR',
      { role: 'DISTRICT_COLLECTOR', allowedActions: ['VIEW_OWN_CASES', 'VIEW_ALL_CASES', 'APPROVE_SCHEME', 'READ_DIGILOCKER_DOCS', 'CONFIGURE_WORKFLOW'] }
    ]
  ]);

  hasPermission(role: GovernmentRole, action: RolePermissions['allowedActions'][number]): boolean {
    const perms = this.roleMap.get(role);
    if (!perms) return false;
    return perms.allowedActions.includes(action);
  }
}

export const rbacEngine = new RBACEngine();
