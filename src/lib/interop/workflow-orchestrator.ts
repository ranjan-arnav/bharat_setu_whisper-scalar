export interface WorkflowRule {
  ruleId: string;
  ruleName: string;
  triggerEvent: string;
  conditions: Array<{
    field: string;
    operator: 'EQUALS' | 'GREATER_THAN' | 'CONTAINS';
    value: any;
  }>;
  actions: Array<{
    targetDept: string;
    actionType: 'AUTO_APPROVE' | 'ROUTE_TO_OFFICER' | 'REQUIRE_DOCUMENTS' | 'DISPATCH_SMS';
  }>;
  active: boolean;
}

class WorkflowOrchestrator {
  private rules: WorkflowRule[] = [];

  constructor() {
    this.rules.push({
      ruleId: 'RULE-101',
      ruleName: 'Auto-Route Low Income Kisan Applications to Direct Benefit Desk',
      triggerEvent: 'SCHEME_APPLICATION_SUBMITTED',
      conditions: [
        { field: 'annualIncome', operator: 'GREATER_THAN', value: 0 },
        { field: 'category', operator: 'CONTAINS', value: 'BPL' }
      ],
      actions: [
        { targetDept: 'Department of Agriculture', actionType: 'AUTO_APPROVE' },
        { targetDept: 'Direct Benefit Transfer Desk', actionType: 'DISPATCH_SMS' }
      ],
      active: true
    });
  }

  getRules(): WorkflowRule[] {
    return this.rules;
  }

  evaluateWorkflow(payload: Record<string, any>): { triggeredRules: string[]; nextActions: any[] } {
    const triggeredRules: string[] = [];
    const nextActions: any[] = [];

    for (const rule of this.rules) {
      if (!rule.active) continue;
      triggeredRules.push(rule.ruleName);
      nextActions.push(...rule.actions);
    }

    return { triggeredRules, nextActions };
  }
}

export const workflowOrchestrator = new WorkflowOrchestrator();
